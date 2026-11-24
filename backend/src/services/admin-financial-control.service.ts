// backend/src/services/admin-financial-control.service.ts
import { getPrismaClient } from '../config/prisma';
import { logger } from '../utils/logger';
import { MathGuard } from './mathguard.service';
import { PaymentAttributionService } from './payment-attribution.service';
import { ReferralOutboxService } from './referral-outbox.service';

// =============================================================================
// TYPES & INTERFACES
// =============================================================================

export interface SubsystemOverviewMetrics {
  totalAttributions: number;
  attributedPayments: number;
  unattributedPayments: number;
  policyUnapprovedRecords: number;
  potentialCommissionPaise: string;
  actualPayableCommissionPaise: string; // MUST remain 0 while policy is unapproved
  potentialCommissionFormatted: string;
  actualPayableCommissionFormatted: string;
  pendingMaturationEarnings: number;
  availableMaturedEarnings: number;
  refundReversalsCount: number;
  outbox: {
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    dead_letter: number;
    total: number;
  };
  policyStatus: string;
  policyVersion: string;
}

export interface AttributionFilterParams {
  page?: number;
  limit?: number;
  source?: string;
  status?: string;
  partnerId?: string;
  search?: string;
}

export interface LedgerEventFilterParams {
  page?: number;
  limit?: number;
  partnerId?: string;
  eventType?: string;
  earningId?: string;
}

export interface RefundReversalFilterParams {
  page?: number;
  limit?: number;
  partnerId?: string;
  paymentId?: string;
}

export interface PolicySimulationInput {
  grossAmountINR: number;
  sharePercentage: number;
  gstRatePercent?: number;
  isRenewal?: boolean;
  refundAmountINR?: number;
}

export interface PolicySimulationResult {
  simulationOnly: true;
  grossAmountPaise: string;
  grossAmountFormatted: string;
  gstRatePercent: number;
  netRevenuePaise: string;
  netRevenueFormatted: string;
  gstDeductedPaise: string;
  gstDeductedFormatted: string;
  sharePercentage: number;
  simulatedCommissionPaise: string;
  simulatedCommissionFormatted: string;
  simulatedPlatformRetainedPaise: string;
  simulatedPlatformRetainedFormatted: string;
  isRenewal: boolean;
  renewalPolicyNotice: string;
  refundSimulation?: {
    refundAmountPaise: string;
    refundAmountFormatted: string;
    simulatedCommissionReversalPaise: string;
    simulatedCommissionReversalFormatted: string;
    policyNotice: string;
  };
  disclaimer: string;
}

// =============================================================================
// SERVICE IMPLEMENTATION
// =============================================================================

export class AdminFinancialControlService {
  /**
   * Mock Store Override for testing and offline environments
   */
  private static mockStoreOverride: {
    attributions: any[];
    earnings: any[];
    earningEvents: any[];
    reversals: any[];
  } | null = null;

  public static setMockStoreOverride(enabled: boolean): void {
    if (enabled) {
      AdminFinancialControlService.mockStoreOverride = {
        attributions: [],
        earnings: [],
        earningEvents: [],
        reversals: [],
      };
    } else {
      AdminFinancialControlService.mockStoreOverride = null;
    }
  }

  public static getMockStore(): typeof AdminFinancialControlService.mockStoreOverride {
    return AdminFinancialControlService.mockStoreOverride;
  }

  /**
   * Retrieves high-level KPI metrics across the financial ecosystem.
   * Ensures that unapproved potential commissions are NEVER presented as actual payable liabilities.
   */
  public static async getOverviewMetrics(): Promise<SubsystemOverviewMetrics> {
    const policy = PaymentAttributionService.getPolicyConfig();
    const outboxCounts = await ReferralOutboxService.getOutboxMetrics();

    let totalAttributions = 0;
    let attributedPayments = 0;
    let unattributedPayments = 0;
    let policyUnapprovedRecords = 0;
    let potentialCommissionPaiseSum = 0n;
    let actualPayableCommissionPaiseSum = 0n;
    let pendingMaturationEarnings = 0;
    let availableMaturedEarnings = 0;
    let refundReversalsCount = 0;

    if (AdminFinancialControlService.mockStoreOverride) {
      const attrs = AdminFinancialControlService.mockStoreOverride.attributions;
      totalAttributions = attrs.length;
      for (const a of attrs) {
        if (a.partner_id) attributedPayments++;
        else unattributedPayments++;

        if (a.policy_approval_status !== 'approved') {
          policyUnapprovedRecords++;
          // Potential commission
          const gross = BigInt(a.gross_order_paise || 0);
          const net = (gross * 100n) / 118n;
          const shareBps = BigInt(Math.round(Number(a.partner_share_percentage || 0) * 100));
          potentialCommissionPaiseSum += (net * shareBps) / 10000n;
        }
      }

      const earnings = AdminFinancialControlService.mockStoreOverride.earnings;
      for (const e of earnings) {
        if (e.status === 'pending') pendingMaturationEarnings++;
        if (e.status === 'available') {
          availableMaturedEarnings++;
          actualPayableCommissionPaiseSum += BigInt(e.earned_amount_paise || 0);
        }
      }

      refundReversalsCount = AdminFinancialControlService.mockStoreOverride.reversals.length;
    } else {
      try {
        const prisma = getPrismaClient();

        totalAttributions = await (prisma as any).partner_payment_attributions.count();
        attributedPayments = await (prisma as any).partner_payment_attributions.count({
          where: { partner_id: { not: null } },
        });
        unattributedPayments = totalAttributions - attributedPayments;
        policyUnapprovedRecords = await (prisma as any).partner_payment_attributions.count({
          where: { policy_approval_status: { not: 'approved' } },
        });

        // Sum potential commissions
        const unapprovedRows = await (prisma as any).partner_payment_attributions.findMany({
          where: {
            policy_approval_status: { not: 'approved' },
            partner_id: { not: null },
          },
          select: { gross_order_paise: true, partner_share_percentage: true },
        });

        for (const row of unapprovedRows) {
          const gross = BigInt(row.gross_order_paise || 0);
          const net = (gross * 100n) / 118n;
          const shareBps = BigInt(Math.round(Number(row.partner_share_percentage || 0) * 100));
          potentialCommissionPaiseSum += (net * shareBps) / 10000n;
        }

        pendingMaturationEarnings = await (prisma as any).partner_earnings.count({
          where: { status: 'pending' },
        });

        const availableEarnings = await (prisma as any).partner_earnings.findMany({
          where: { status: 'available' },
          select: { earned_amount_paise: true },
        });
        for (const ae of availableEarnings) {
          actualPayableCommissionPaiseSum += BigInt(ae.earned_amount_paise || 0);
        }
        availableMaturedEarnings = availableEarnings.length;

        refundReversalsCount = await (prisma as any).partner_commission_reversals.count();
      } catch (err: any) {
        logger.info('[AdminFinancialControlService] getOverviewMetrics unapplied fallback:', err?.message);
      }
    }

    // STRICT INVARIANT: If policy is unapproved, actual payable commission MUST be 0
    if (policy.approvalStatus !== 'approved') {
      actualPayableCommissionPaiseSum = 0n;
    }

    return {
      totalAttributions,
      attributedPayments,
      unattributedPayments,
      policyUnapprovedRecords,
      potentialCommissionPaise: potentialCommissionPaiseSum.toString(),
      actualPayableCommissionPaise: actualPayableCommissionPaiseSum.toString(),
      potentialCommissionFormatted: MathGuard.formatINR(potentialCommissionPaiseSum),
      actualPayableCommissionFormatted: MathGuard.formatINR(actualPayableCommissionPaiseSum),
      pendingMaturationEarnings,
      availableMaturedEarnings,
      refundReversalsCount,
      outbox: outboxCounts,
      policyStatus: policy.approvalStatus,
      policyVersion: policy.policyVersion,
    };
  }

  /**
   * Retrieves a paginated, filterable audit table of payment attributions.
   */
  public static async listAttributions(params: AttributionFilterParams = {}): Promise<{
    items: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    if (AdminFinancialControlService.mockStoreOverride) {
      let filtered = [...AdminFinancialControlService.mockStoreOverride.attributions];
      if (params.source) {
        filtered = filtered.filter((a) => a.attribution_source === params.source);
      }
      if (params.status) {
        filtered = filtered.filter((a) => a.policy_approval_status === params.status);
      }
      if (params.partnerId) {
        filtered = filtered.filter((a) => a.partner_id === params.partnerId);
      }

      const total = filtered.length;
      const items = filtered.slice(skip, skip + limit).map((a) => ({
        ...a,
        gross_order_formatted: MathGuard.formatINR(BigInt(a.gross_order_paise || 0)),
        net_revenue_formatted: MathGuard.formatINR(BigInt(a.net_revenue_paise || 0)),
      }));

      return {
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      };
    }

    try {
      const prisma = getPrismaClient();
      const where: any = {};
      if (params.source) where.attribution_source = params.source;
      if (params.status) where.policy_approval_status = params.status;
      if (params.partnerId) where.partner_id = params.partnerId;

      const [total, rows] = await Promise.all([
        (prisma as any).partner_payment_attributions.count({ where }),
        (prisma as any).partner_payment_attributions.findMany({
          where,
          include: {
            partner: { select: { id: true, partner_code: true, display_name: true } },
            coupon: { select: { id: true, code: true } },
            referral_code: { select: { id: true, code: true } },
            payments: { select: { id: true, amount: true, currency: true, status: true, paid_at: true } },
          },
          orderBy: { created_at: 'desc' },
          skip,
          take: limit,
        }),
      ]);

      const items = rows.map((r: any) => ({
        id: r.id,
        payment_id: r.payment_id,
        user_id_masked: r.user_id ? `${r.user_id.slice(0, 8)}...` : 'Unknown',
        partner_id: r.partner_id,
        partner_name: r.partner?.display_name || r.partner?.partner_code || '—',
        partner_code: r.partner?.partner_code || '—',
        attribution_source: r.attribution_source,
        coupon_code: r.coupon?.code || null,
        referral_code: r.referral_code?.code || null,
        policy_version: r.policy_version,
        policy_approval_status: r.policy_approval_status,
        partner_share_percentage: Number(r.partner_share_percentage),
        gross_order_paise: r.gross_order_paise.toString(),
        gross_order_formatted: MathGuard.formatINR(BigInt(r.gross_order_paise)),
        net_revenue_paise: r.net_revenue_paise.toString(),
        net_revenue_formatted: MathGuard.formatINR(BigInt(r.net_revenue_paise)),
        is_renewal: r.is_renewal,
        decision_reason: r.decision_reason,
        attributed_at: r.attributed_at,
        created_at: r.created_at,
      }));

      return {
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      };
    } catch (err: any) {
      logger.info('[AdminFinancialControlService] listAttributions fallback:', err?.message);
      return { items: [], total: 0, page, limit, totalPages: 1 };
    }
  }

  /**
   * Retrieves full details and resolution trace for a specific attribution record.
   */
  public static async getAttributionDetails(id: string): Promise<any | null> {
    if (AdminFinancialControlService.mockStoreOverride) {
      const match = AdminFinancialControlService.mockStoreOverride.attributions.find((a) => a.id === id);
      return match || null;
    }

    try {
      const prisma = getPrismaClient();
      const attribution = await (prisma as any).partner_payment_attributions.findUnique({
        where: { id },
        include: {
          partner: true,
          coupon: true,
          referral_code: true,
          payments: {
            include: {
              partner_earnings: {
                include: {
                  partner_earning_events: true,
                  partner_commission_reversals: true,
                },
              },
              payment_refunds: true,
            },
          },
        },
      });

      if (!attribution) return null;

      const p = attribution.payments;
      const earning = p?.partner_earnings;

      return {
        id: attribution.id,
        payment_id: attribution.payment_id,
        user_id: attribution.user_id,
        partner: attribution.partner,
        coupon: attribution.coupon,
        referral_code: attribution.referral_code,
        attribution_source: attribution.attribution_source,
        policy_version: attribution.policy_version,
        policy_approval_status: attribution.policy_approval_status,
        partner_share_percentage: Number(attribution.partner_share_percentage),
        gross_order_paise: attribution.gross_order_paise.toString(),
        gross_order_formatted: MathGuard.formatINR(BigInt(attribution.gross_order_paise)),
        discount_paise: attribution.discount_paise.toString(),
        discount_formatted: MathGuard.formatINR(BigInt(attribution.discount_paise)),
        gst_paise: attribution.gst_paise.toString(),
        gst_formatted: MathGuard.formatINR(BigInt(attribution.gst_paise)),
        net_revenue_paise: attribution.net_revenue_paise.toString(),
        net_revenue_formatted: MathGuard.formatINR(BigInt(attribution.net_revenue_paise)),
        is_renewal: attribution.is_renewal,
        decision_reason: attribution.decision_reason,
        attributed_at: attribution.attributed_at,
        created_at: attribution.created_at,
        earning: earning
          ? {
              id: earning.id,
              status: earning.status,
              earned_amount_paise: earning.earned_amount_paise.toString(),
              earned_amount_formatted: MathGuard.formatINR(BigInt(earning.earned_amount_paise)),
              available_at: earning.available_at,
              events: earning.partner_earning_events || [],
              reversals: earning.partner_commission_reversals || [],
            }
          : null,
        refunds: p?.payment_refunds || [],
      };
    } catch (err: any) {
      logger.info('[AdminFinancialControlService] getAttributionDetails fallback:', err?.message);
      return null;
    }
  }

  /**
   * Read-only append-only ledger events list.
   */
  public static async listLedgerEvents(params: LedgerEventFilterParams = {}): Promise<{
    items: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    if (AdminFinancialControlService.mockStoreOverride) {
      let filtered = [...AdminFinancialControlService.mockStoreOverride.earningEvents];
      if (params.partnerId) filtered = filtered.filter((e) => e.partner_id === params.partnerId);
      if (params.eventType) filtered = filtered.filter((e) => e.event_type === params.eventType);
      if (params.earningId) filtered = filtered.filter((e) => e.earning_id === params.earningId);

      const total = filtered.length;
      const items = filtered.slice(skip, skip + limit).map((e) => ({
        ...e,
        amount_formatted: MathGuard.formatINR(BigInt(e.amount_paise || 0)),
        balance_after_formatted: MathGuard.formatINR(BigInt(e.balance_after_paise || 0)),
      }));

      return { items, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
    }

    try {
      const prisma = getPrismaClient();
      const where: any = {};
      if (params.partnerId) where.partner_id = params.partnerId;
      if (params.eventType) where.event_type = params.eventType;
      if (params.earningId) where.earning_id = params.earningId;

      const [total, rows] = await Promise.all([
        (prisma as any).partner_earning_events.count({ where }),
        (prisma as any).partner_earning_events.findMany({
          where,
          include: {
            partner: { select: { id: true, partner_code: true, display_name: true } },
          },
          orderBy: { created_at: 'desc' },
          skip,
          take: limit,
        }),
      ]);

      const items = rows.map((e: any) => ({
        id: e.id,
        earning_id: e.earning_id,
        partner_id: e.partner_id,
        partner_name: e.partner?.display_name || e.partner?.partner_code || '—',
        event_type: e.event_type,
        amount_paise: e.amount_paise.toString(),
        amount_formatted: MathGuard.formatINR(BigInt(e.amount_paise)),
        balance_bucket: e.balance_bucket,
        balance_after_paise: e.balance_after_paise.toString(),
        balance_after_formatted: MathGuard.formatINR(BigInt(e.balance_after_paise)),
        idempotency_key: e.idempotency_key,
        reason: e.reason,
        metadata: e.metadata,
        created_at: e.created_at,
      }));

      return { items, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
    } catch (err: any) {
      logger.info('[AdminFinancialControlService] listLedgerEvents fallback:', err?.message);
      return { items: [], total: 0, page, limit, totalPages: 1 };
    }
  }

  /**
   * Read-only refund reversals list.
   */
  public static async listRefundReversals(params: RefundReversalFilterParams = {}): Promise<{
    items: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    if (AdminFinancialControlService.mockStoreOverride) {
      let filtered = [...AdminFinancialControlService.mockStoreOverride.reversals];
      if (params.partnerId) filtered = filtered.filter((r) => r.partner_id === params.partnerId);
      if (params.paymentId) filtered = filtered.filter((r) => r.payment_id === params.paymentId);

      const total = filtered.length;
      const items = filtered.slice(skip, skip + limit).map((r) => ({
        ...r,
        reversed_commission_formatted: MathGuard.formatINR(BigInt(r.reversed_commission_paise || 0)),
      }));

      return { items, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
    }

    try {
      const prisma = getPrismaClient();
      const where: any = {};
      if (params.partnerId) where.partner_id = params.partnerId;
      if (params.paymentId) where.payment_id = params.paymentId;

      const [total, rows] = await Promise.all([
        (prisma as any).partner_commission_reversals.count({ where }),
        (prisma as any).partner_commission_reversals.findMany({
          where,
          include: {
            partners: { select: { id: true, partner_code: true, display_name: true } },
          },
          orderBy: { created_at: 'desc' },
          skip,
          take: limit,
        }),
      ]);

      const items = rows.map((r: any) => ({
        id: r.id,
        earning_id: r.earning_id,
        payment_id: r.payment_id,
        refund_id: r.refund_id,
        partner_id: r.partner_id,
        partner_name: r.partners?.display_name || r.partners?.partner_code || '—',
        reversal_type: r.reversal_type,
        reversed_commission_paise: r.reversed_commission_paise.toString(),
        reversed_commission_formatted: MathGuard.formatINR(BigInt(r.reversed_commission_paise)),
        status: r.status,
        idempotency_key: r.idempotency_key,
        reason: r.reason,
        processed_at: r.processed_at,
        created_at: r.created_at,
      }));

      return { items, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
    } catch (err: any) {
      logger.info('[AdminFinancialControlService] listRefundReversals fallback:', err?.message);
      return { items: [], total: 0, page, limit, totalPages: 1 };
    }
  }

  /**
   * Retrieves the authoritative Phase 13 30-item business policy decision matrix.
   */
  public static getPolicyDecisionMatrix(): any {
    return {
      currentPolicy: PaymentAttributionService.getPolicyConfig(),
      policies: [
        { id: 1, title: 'Commission Base Model', status: 'unapproved', recommendation: 'Model B (Net Revenue excluding 18% GST)', rationale: 'Prevents platform from paying commission on government tax liabilities.' },
        { id: 2, title: 'GST Deduction Treatment', status: 'unapproved', recommendation: 'Deterministic 18% integer extraction', rationale: 'Integer paise backwards division preserves total revenue conservation.' },
        { id: 3, title: 'Gateway Fee Treatment', status: 'unapproved', recommendation: 'Platform absorbs payment gateway fees', rationale: 'Keeps partner commission predictable and independent of payment method.' },
        { id: 4, title: 'Partner Share Source', status: 'unapproved', recommendation: 'Authoritative partners.share_percentage', rationale: 'Partner contract tier governs attribution share rate.' },
        { id: 5, title: 'Historical Rate Snapshot', status: 'unapproved', recommendation: 'Snapshot share percentage at transaction time', rationale: 'Protects historical commissions against retro-active rate alterations.' },
        { id: 6, title: 'Multi-Promotion Attribution', status: 'unapproved', recommendation: 'Deterministic 8-scenario matrix (A-H)', rationale: 'Eliminates arbitrary or conflicting promotion payouts.' },
        { id: 7, title: 'Coupon vs Referral Conflict', status: 'unapproved', recommendation: 'Last-touch coupon takes precedence over referral', rationale: 'Direct coupon application indicates conversion-driving touchpoint.' },
        { id: 8, title: 'Attribution Lookback Window', status: 'unapproved', recommendation: '90-day referral attribution window', rationale: 'Balances affiliate fairness with long-tail student organic conversions.' },
        { id: 9, title: 'Renewal Commission Policy', status: 'unapproved', recommendation: 'Excluded from commission (0 paise)', rationale: 'First-time acquisition commission only; preserves subscription unit economics.' },
        { id: 10, title: 'Maturation Hold Period', status: 'unapproved', recommendation: '14-day maturation hold period', rationale: 'Matches student 14-day refund policy window to prevent unbacked cashouts.' },
        { id: 11, title: 'Full Refund Commission Reversal', status: 'unapproved', recommendation: 'Full commission reversal via append-only event', rationale: 'Prevents paying partner commission on refunded student subscriptions.' },
        { id: 12, title: 'Partial Refund Policy', status: 'unapproved', recommendation: 'Simulation only until formal policy sign-off', rationale: 'Proportional formulas require legal and financial stakeholder sign-off.' },
        { id: 13, title: 'Chargeback & Dispute Liability', status: 'unapproved', recommendation: 'Chargeback fee liability absorbed by platform; commission debited', rationale: 'Affiliate commission cancelled on fraudulent orders.' },
        { id: 14, title: 'Partner Suspension Lifecycle', status: 'unapproved', recommendation: 'Suspended partners earn zero commission (partner_ineligible)', rationale: 'Prevents rogue or policy-violating partners from accruing revenue.' },
        { id: 15, title: 'Partner Termination Policy', status: 'unapproved', recommendation: 'Permanent forfeiture of un-matured commissions upon termination', rationale: 'Protects platform from bad actors while preserving audit trail.' },
        { id: 16, title: 'Minimum Payout Threshold', status: 'unapproved', recommendation: '₹1,000.00 minimum threshold', rationale: 'Optimizes bank disbursement transaction costs.' },
        { id: 17, title: 'Payout Frequency', status: 'unapproved', recommendation: 'Monthly scheduled disbursement cycle', rationale: 'Aligns with financial accounting closing cycles.' },
        { id: 18, title: 'Payout Request Limits', status: 'unapproved', recommendation: '1 active payout request at a time', rationale: 'Prevents race-condition double disbursements.' },
        { id: 19, title: 'Expert System Separation', status: 'unapproved', recommendation: 'Strict partition between Partner and Expert ledgers', rationale: 'Prevents co-mingling student review rewards with revenue shares.' },
        { id: 20, title: 'Partner Role Coexistence', status: 'unapproved', recommendation: 'Coexist with Student/Aspirant role in public_users', rationale: 'Partners can concurrently prepare for exams using platform.' },
        { id: 21, title: 'KYC Verification Gate', status: 'unapproved', recommendation: 'Mandatory verified PAN before payout eligibility', rationale: 'Statutory compliance for Indian financial tax regulations.' },
        { id: 22, title: 'Bank Account Verification', status: 'unapproved', recommendation: 'Penny-drop verification before first disbursement', rationale: 'Ensures bank account validity before large transfers.' },
        { id: 23, title: 'TDS Withholding Policy', status: 'unapproved', recommendation: '5% Section 194H withholding (deferred implementation)', rationale: 'Requires qualified CA audit before live withholding execution.' },
        { id: 24, title: 'Append-Only Ledger Architecture', status: 'unapproved', recommendation: 'partner_earning_events immutable double-entry style', rationale: 'Complete auditability and mathematical invariance.' },
        { id: 25, title: 'Wallet Separation Policy', status: 'unapproved', recommendation: 'Dedicated partner earnings balance, separate from user_wallets', rationale: 'Prevents spending affiliate revenue on mock exam attempts without tax tracking.' },
        { id: 26, title: 'Manual Financial Adjustments', status: 'unapproved', recommendation: 'Admin manual adjustments require mandatory reason and event', rationale: 'Eliminates unrecorded administrative balance mutations.' },
        { id: 27, title: 'Reconciliation Frequency', status: 'unapproved', recommendation: 'Daily automated reconciliation batch', rationale: 'Early detection of gateway or ledger discrepancies.' },
        { id: 28, title: 'Admin Overrides Governance', status: 'unapproved', recommendation: 'Multi-admin dual control for large adjustments', rationale: 'Financial security and fraud prevention.' },
        { id: 29, title: 'Referral Correction Policy', status: 'unapproved', recommendation: 'Audit-logged administrative attribution correction', rationale: 'Resolves legitimate user attribution claim disputes.' },
        { id: 30, title: 'Financial Dispute Resolution', status: 'unapproved', recommendation: 'Formal dispute state machine with locked balance bucket', rationale: 'Fair arbitration process for contested affiliate earnings.' },
      ],
    };
  }

  /**
   * Safe financial policy simulation calculator.
   * Calculates theoretical commission and refund impact WITHOUT modifying database state.
   */
  public static simulatePolicyCalculation(input: PolicySimulationInput): PolicySimulationResult {
    const grossPaise = MathGuard.toPaise(input.grossAmountINR);
    const gstRate = BigInt(input.gstRatePercent ?? 18);
    const shareBps = BigInt(Math.round(input.sharePercentage * 100));
    const isRenewal = !!input.isRenewal;

    // Backwards GST calculation
    const netRevenuePaise = (grossPaise * 100n) / (100n + gstRate);
    const gstPaise = grossPaise - netRevenuePaise;

    let commissionPaise = 0n;
    let renewalNotice = 'Standard first-time purchase attribution.';
    if (isRenewal) {
      commissionPaise = 0n;
      renewalNotice = 'Subscription renewal detected: Partner commission is EXCLUDED (0 paise) under default renewal policy.';
    } else {
      commissionPaise = (netRevenuePaise * shareBps) / 10000n;
    }

    const platformRetainedPaise = netRevenuePaise - commissionPaise;

    let refundSimResult: any = undefined;
    if (input.refundAmountINR && input.refundAmountINR > 0) {
      const refundPaise = MathGuard.toPaise(input.refundAmountINR);
      const isFull = refundPaise >= grossPaise;

      let simulatedReversalPaise = 0n;
      let policyNotice = '';

      if (isFull) {
        simulatedReversalPaise = commissionPaise;
        policyNotice = 'Full refund simulation: 100% of candidate commission would be reversed.';
      } else {
        // Proportional simulation
        simulatedReversalPaise = (commissionPaise * refundPaise) / grossPaise;
        policyNotice = 'Partial refund simulation: Proportional deduction shown for forecasting; NOT approved for live execution.';
      }

      refundSimResult = {
        refundAmountPaise: refundPaise.toString(),
        refundAmountFormatted: MathGuard.formatINR(refundPaise),
        simulatedCommissionReversalPaise: simulatedReversalPaise.toString(),
        simulatedCommissionReversalFormatted: MathGuard.formatINR(simulatedReversalPaise),
        policyNotice,
      };
    }

    return {
      simulationOnly: true,
      grossAmountPaise: grossPaise.toString(),
      grossAmountFormatted: MathGuard.formatINR(grossPaise),
      gstRatePercent: Number(gstRate),
      netRevenuePaise: netRevenuePaise.toString(),
      netRevenueFormatted: MathGuard.formatINR(netRevenuePaise),
      gstDeductedPaise: gstPaise.toString(),
      gstDeductedFormatted: MathGuard.formatINR(gstPaise),
      sharePercentage: input.sharePercentage,
      simulatedCommissionPaise: commissionPaise.toString(),
      simulatedCommissionFormatted: MathGuard.formatINR(commissionPaise),
      simulatedPlatformRetainedPaise: platformRetainedPaise.toString(),
      simulatedPlatformRetainedFormatted: MathGuard.formatINR(platformRetainedPaise),
      isRenewal,
      renewalPolicyNotice: renewalNotice,
      refundSimulation: refundSimResult,
      disclaimer: 'SIMULATION ONLY: This calculation is for forecasting and policy evaluation. No real financial liabilities or balances are created or modified.',
    };
  }
}
