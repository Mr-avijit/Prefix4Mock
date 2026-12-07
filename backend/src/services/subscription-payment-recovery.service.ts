// backend/src/services/subscription-payment-recovery.service.ts
import { getDbPool } from "../config/db";
import {
  BillingDbPoolLike,
  BillingVerificationStatus,
  maskEmailForFinancialOps,
  parseAmountToPaise,
} from "./billing-invoice-integrity.service";
import { SubscriptionLifecycleStateMachine } from "./subscription-lifecycle-state-machine.service";

export const SUBSCRIPTION_RECOVERY_CODES = [
  "STUCK_PENDING_PAYMENT",
  "PAYMENT_MISSING_WEBHOOK_EVENT",
  "FAILED_OR_DEAD_LETTER_WEBHOOK_JOB",
  "PAYMENT_SUCCESS_WITHOUT_ACTIVATION",
  "ACTIVATION_WITHOUT_VERIFIED_PAYMENT",
  "DUPLICATE_ACTIVE_SUBSCRIPTION",
  "RENEWAL_PAYMENT_MISMATCH",
  "INTERRUPTED_OR_UNCERTAIN_PAYMENT",
  "REFUND_ENTITLEMENT_MISMATCH",
  "OPEN_PAYMENT_RECON_FINDING",
] as const;

export type SubscriptionRecoveryCode = (typeof SUBSCRIPTION_RECOVERY_CODES)[number];

export interface SubscriptionRecoveryAlertDto {
  code: SubscriptionRecoveryCode;
  severity: "critical" | "warning" | "info";
  entityType: "payment" | "subscription" | "webhook" | "renewal";
  recordRef: string;
  userRef: string | null;
  expectedCondition: string;
  actualCondition: string;
  differencePaise: string;
  detectedAt: string;
}

export interface PaymentLifecycleSummaryRowDto {
  id: string;
  orderRef: string;
  gatewayPaymentRef: string | null;
  gateway: string;
  userRef: string;
  maskedEmail: string;
  subscriptionId: string | null;
  subscriptionStatus: string | null;
  amountPaise: string;
  currency: string;
  paymentStatus: string;
  latestTransitionState: string | null;
  transitionCount: number;
  refundStatus: string | null;
  recoveryStatus: BillingVerificationStatus;
  alertCodes: string[];
  createdAt: string;
  paidAt: string | null;
}

export interface WebhookTimelineRowDto {
  eventId: string;
  eventType: string;
  signatureValid: boolean;
  processed: boolean;
  jobStatus: string | null;
  attemptCount: number;
  hasError: boolean;
  receivedAt: string;
  processedAt: string | null;
}

export interface AdminSubscriptionOpsReportDto {
  generatedAt: string;
  readOnly: true;
  autoRepairPerformed: false;
  manualMutationsBlocked: true;
  summary: {
    overallStatus: BillingVerificationStatus;
    automatedRecoveryStatus: "BLOCKED";
    paymentsChecked: number;
    subscriptionsChecked: number;
    webhooksChecked: number;
    transitionsChecked: number;
    refundsChecked: number;
    stuckPendingCount: number;
    missingWebhookCount: number;
    failedPaymentsCount: number;
    uncertainPaymentsCount: number;
    duplicateActiveSubsCount: number;
    openAlertsCount: number;
    criticalCount: number;
    warningCount: number;
  };
  appliedFilters: {
    status: string;
    severity: string;
    code: string;
    from: string | null;
    to: string | null;
    search: string;
    page: number;
    limit: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  alerts: SubscriptionRecoveryAlertDto[];
  paymentLifecycles: PaymentLifecycleSummaryRowDto[];
  webhookTimeline: WebhookTimelineRowDto[];
  unavailableData: string[];
}

export interface SubscriptionOpsFilterInput {
  status?: string;
  severity?: string;
  code?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
  nowMs?: number;
}

function toIsoSafe(val: unknown): string {
  if (!val) return new Date(0).toISOString();
  const d = val instanceof Date ? val : new Date(String(val));
  return Number.isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString();
}

export class SubscriptionPaymentRecoveryService {
  private static async checkExistingTables(
    pool: BillingDbPoolLike,
    names: string[]
  ): Promise<Set<string>> {
    try {
      const res = await pool.query(
        `
        SELECT tablename AS table_name
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename = ANY($1::text[])
        `,
        [names]
      );
      return new Set((res.rows || []).map((r: any) => String(r.table_name)));
    } catch {
      try {
        const res = await pool.query(
          `
          SELECT table_name
          FROM information_schema.tables
          WHERE table_schema = 'public'
            AND table_name = ANY($1::text[])
          `,
          [names]
        );
        return new Set((res.rows || []).map((r: any) => String(r.table_name)));
      } catch {
        return new Set();
      }
    }
  }

  /**
   * Read-only operational diagnostic and payment/subscription recovery scanner.
   * Performs ZERO automatic retries, captures, refunds, or subscription repairs.
   */
  public static async getOperationsReport(
    filters: SubscriptionOpsFilterInput = {},
    deps?: { dbPool?: BillingDbPoolLike }
  ): Promise<AdminSubscriptionOpsReportDto> {
    const pool = deps?.dbPool ?? getDbPool();
    const nowMs = filters.nowMs ?? Date.now();
    const detectedAt = new Date(nowMs).toISOString();
    const pendingThresholdMs = 15 * 60 * 1000;
    const unavailableData: string[] = [];

    const page = Math.max(1, Number(filters.page || 1));
    const limit = Math.min(50, Math.max(1, Number(filters.limit || 20)));
    const statusFilter = String(filters.status || "all").toLowerCase().trim();
    const severityFilter = String(filters.severity || "all").toLowerCase().trim();
    const codeFilter = String(filters.code || "all").trim();
    const searchFilter = String(filters.search || "").trim();
    const searchLower = searchFilter.toLowerCase();
    const fromMs = filters.from ? new Date(`${filters.from}T00:00:00.000Z`).getTime() : null;
    const toMs = filters.to ? new Date(`${filters.to}T00:00:00.000Z`).getTime() + 86400000 : null;

    const targetTables = [
      "payments",
      "user_subscriptions",
      "razorpay_subscriptions",
      "razorpay_webhook_events",
      "webhook_processing_jobs",
      "payment_refunds",
      "payment_state_transitions",
      "payment_reconciliation_findings",
      "users",
    ];
    const present = await this.checkExistingTables(pool, targetTables);

    let paymentRows: any[] = [];
    let subRows: any[] = [];
    let rzpSubRows: any[] = [];
    let webhookRows: any[] = [];
    let jobRows: any[] = [];
    let refundRows: any[] = [];
    let transitionRows: any[] = [];
    let reconFindingRows: any[] = [];

    if (present.has("payments")) {
      const res = await pool.query(
        `
        SELECT
          p.id,
          p.user_id,
          p.subscription_id,
          p.gateway,
          p.gateway_order_id,
          p.gateway_payment_id,
          p.amount,
          p.currency,
          p.status,
          p.paid_at,
          p.metadata,
          p.created_at,
          u.email AS user_email
        FROM public.payments p
        LEFT JOIN public.users u ON u.id = p.user_id
        ORDER BY p.created_at DESC
        LIMIT 500
        `,
        []
      );
      paymentRows = res.rows || [];
    } else {
      unavailableData.push("table public.payments");
    }

    if (present.has("user_subscriptions")) {
      const res = await pool.query(
        `
        SELECT
          id,
          user_id,
          plan_id,
          status,
          starts_at,
          ends_at,
          auto_renew,
          price,
          payment_status,
          grace_period_end,
          created_at
        FROM public.user_subscriptions
        ORDER BY created_at DESC
        LIMIT 500
        `,
        []
      );
      subRows = res.rows || [];
    } else {
      unavailableData.push("table public.user_subscriptions");
    }

    if (present.has("razorpay_subscriptions")) {
      const res = await pool.query(
        `
        SELECT
          id,
          user_id,
          subscription_id,
          razorpay_subscription_id,
          auto_renew_enabled,
          auto_renew_status,
          current_billing_period_end
        FROM public.razorpay_subscriptions
        LIMIT 500
        `,
        []
      );
      rzpSubRows = res.rows || [];
    } else {
      unavailableData.push("table public.razorpay_subscriptions");
    }

    if (present.has("razorpay_webhook_events")) {
      const res = await pool.query(
        `
        SELECT
          id,
          event_id,
          event_type,
          payload,
          signature_valid,
          processed,
          error_message,
          received_at,
          processed_at,
          attempt_count
        FROM public.razorpay_webhook_events
        ORDER BY received_at DESC
        LIMIT 300
        `,
        []
      );
      webhookRows = res.rows || [];
    } else {
      unavailableData.push("table public.razorpay_webhook_events");
    }

    if (present.has("webhook_processing_jobs")) {
      const res = await pool.query(
        `
        SELECT
          job_id,
          event_id,
          status,
          attempt_count,
          last_error
        FROM public.webhook_processing_jobs
        LIMIT 300
        `,
        []
      );
      jobRows = res.rows || [];
    } else {
      unavailableData.push("table public.webhook_processing_jobs");
    }

    if (present.has("payment_refunds")) {
      const res = await pool.query(
        `
        SELECT id, payment_id, amount, status, created_at
        FROM public.payment_refunds
        ORDER BY created_at DESC
        LIMIT 300
        `,
        []
      );
      refundRows = res.rows || [];
    } else {
      unavailableData.push("table public.payment_refunds");
    }

    if (present.has("payment_state_transitions")) {
      const res = await pool.query(
        `
        SELECT id, payment_id, from_status, to_status, actor_type, created_at
        FROM public.payment_state_transitions
        ORDER BY created_at DESC
        LIMIT 500
        `,
        []
      );
      transitionRows = res.rows || [];
    } else {
      unavailableData.push("table public.payment_state_transitions");
    }

    if (present.has("payment_reconciliation_findings")) {
      const res = await pool.query(
        `
        SELECT id, discrepancy_type, order_id, payment_id, expected_state, actual_state, detected_at, resolved_at
        FROM public.payment_reconciliation_findings
        WHERE resolved_at IS NULL
        ORDER BY detected_at DESC
        LIMIT 200
        `,
        []
      );
      reconFindingRows = res.rows || [];
    }

    const alerts: SubscriptionRecoveryAlertDto[] = [];
    const paymentAlertCodesMap = new Map<string, Set<string>>();

    const pushAlert = (alert: SubscriptionRecoveryAlertDto, paymentId?: string) => {
      alerts.push(alert);
      if (paymentId) {
        const set = paymentAlertCodesMap.get(paymentId) || new Set<string>();
        set.add(alert.code);
        paymentAlertCodesMap.set(paymentId, set);
      }
    };

    const subById = new Map<string, any>(subRows.map((s) => [String(s.id), s]));
    const jobByEventId = new Map<string, any>(jobRows.map((j) => [String(j.event_id), j]));
    const refundsByPaymentId = new Map<string, any[]>();
    for (const ref of refundRows) {
      const pid = String(ref.payment_id);
      const list = refundsByPaymentId.get(pid) || [];
      list.push(ref);
      refundsByPaymentId.set(pid, list);
    }

    const transitionsByPaymentId = new Map<string, any[]>();
    for (const t of transitionRows) {
      const pid = String(t.payment_id);
      const list = transitionsByPaymentId.get(pid) || [];
      list.push(t);
      transitionsByPaymentId.set(pid, list);
    }

    // Build quick webhook entity index for missing-webhook detection
    const webhookOrderIds = new Set<string>();
    const webhookPaymentIds = new Set<string>();
    for (const wh of webhookRows) {
      const payload = wh.payload && typeof wh.payload === "object" ? wh.payload : {};
      const orderId =
        payload?.payload?.order?.entity?.id || payload?.payload?.payment?.entity?.order_id;
      const gPayId = payload?.payload?.payment?.entity?.id;
      if (orderId) webhookOrderIds.add(String(orderId));
      if (gPayId) webhookPaymentIds.add(String(gPayId));

      const job = jobByEventId.get(String(wh.event_id));
      if (
        wh.signature_valid === false ||
        (job && (job.status === "failed" || job.status === "dead_letter"))
      ) {
        pushAlert({
          code: "FAILED_OR_DEAD_LETTER_WEBHOOK_JOB",
          severity: wh.signature_valid === false || job?.status === "dead_letter" ? "critical" : "warning",
          entityType: "webhook",
          recordRef: `webhook:${String(wh.event_id).slice(0, 24)}`,
          userRef: null,
          expectedCondition: "Valid signature & completed webhook job processing",
          actualCondition:
            wh.signature_valid === false
              ? `Invalid webhook signature on event type ${String(wh.event_type)}`
              : `Job status=${String(job?.status)} attempts=${Number(job?.attempt_count || 0)}`,
          differencePaise: "0",
          detectedAt: toIsoSafe(wh.received_at),
        });
      }
    }

    let stuckPendingCount = 0;
    let missingWebhookCount = 0;
    let failedPaymentsCount = 0;
    let uncertainPaymentsCount = 0;

    const paidPaymentSubIds = new Set<string>();
    for (const p of paymentRows) {
      const pId = String(p.id);
      const pStatus = String(p.status || "").toLowerCase();
      const createdAtMs = new Date(p.created_at || 0).getTime();
      const ageMs = !Number.isNaN(createdAtMs) ? nowMs - createdAtMs : 0;
      const payPaise = parseAmountToPaise(p.amount) ?? 0n;
      const uRef = p.user_id ? `usr_${String(p.user_id).slice(0, 8)}` : null;

      if (pStatus === "paid" || pStatus === "captured" || pStatus === "refunded" || pStatus === "partially_refunded") {
        if (p.subscription_id) paidPaymentSubIds.add(String(p.subscription_id));
      }
      if (pStatus === "failed") {
        failedPaymentsCount++;
      }

      if ((pStatus === "created" || pStatus === "pending" || pStatus === "authorized") && ageMs > pendingThresholdMs) {
        stuckPendingCount++;
        pushAlert(
          {
            code: "STUCK_PENDING_PAYMENT",
            severity: "warning",
            entityType: "payment",
            recordRef: `payment:${pId.slice(0, 8)}`,
            userRef: uRef,
            expectedCondition: "Payment settles or expires within 15 minutes of initiation",
            actualCondition: `Payment remained in '${pStatus}' for ${Math.floor(ageMs / 60000)} minute(s)`,
            differencePaise: payPaise.toString(),
            detectedAt: toIsoSafe(p.created_at),
          },
          pId
        );
      }

      const pTransitions = transitionsByPaymentId.get(pId) || [];
      const latestTransition = pTransitions[0]?.to_status
        ? String(pTransitions[0].to_status).toUpperCase()
        : null;

      if (
        pStatus === "authorized" ||
        latestTransition === "AUTHORIZED" ||
        latestTransition === "PROCESSING" ||
        latestTransition === "DISPUTED"
      ) {
        uncertainPaymentsCount++;
        pushAlert(
          {
            code: "INTERRUPTED_OR_UNCERTAIN_PAYMENT",
            severity: "warning",
            entityType: "payment",
            recordRef: `payment:${pId.slice(0, 8)}`,
            userRef: uRef,
            expectedCondition: "Settled terminal capture/failure state",
            actualCondition: `Uncertain outcome retained pending reconciliation (db=${pStatus}, transition=${latestTransition || "none"})`,
            differencePaise: payPaise.toString(),
            detectedAt: toIsoSafe(pTransitions[0]?.created_at || p.created_at),
          },
          pId
        );
      }

      if (
        String(p.gateway || "").toLowerCase() === "razorpay" &&
        ageMs > pendingThresholdMs &&
        (p.gateway_order_id || p.gateway_payment_id) &&
        !webhookOrderIds.has(String(p.gateway_order_id || "")) &&
        !webhookPaymentIds.has(String(p.gateway_payment_id || ""))
      ) {
        missingWebhookCount++;
        pushAlert(
          {
            code: "PAYMENT_MISSING_WEBHOOK_EVENT",
            severity: "warning",
            entityType: "payment",
            recordRef: `payment:${pId.slice(0, 8)}`,
            userRef: uRef,
            expectedCondition: "Gateway webhook audit event recorded for Razorpay payment",
            actualCondition: "No matching razorpay_webhook_events record found",
            differencePaise: payPaise.toString(),
            detectedAt: toIsoSafe(p.created_at),
          },
          pId
        );
      }

      const linkedSub = p.subscription_id ? subById.get(String(p.subscription_id)) : null;
      if (pStatus === "paid" && linkedSub) {
        const sStatus = String(linkedSub.status || "").toLowerCase();
        if (sStatus === "pending" || sStatus === "grace_period") {
          pushAlert(
            {
              code: "PAYMENT_SUCCESS_WITHOUT_ACTIVATION",
              severity: "critical",
              entityType: "subscription",
              recordRef: `sub:${String(linkedSub.id).slice(0, 8)}`,
              userRef: uRef,
              expectedCondition: "Paid payment must activate subscription ('active')",
              actualCondition: `Payment paid but subscription remains '${sStatus}'`,
              differencePaise: payPaise.toString(),
              detectedAt: toIsoSafe(p.paid_at || p.created_at),
            },
            pId
          );
        }
      }

      if (pStatus === "refunded" && linkedSub && String(linkedSub.status || "").toLowerCase() === "active") {
        pushAlert(
          {
            code: "REFUND_ENTITLEMENT_MISMATCH",
            severity: "critical",
            entityType: "subscription",
            recordRef: `sub:${String(linkedSub.id).slice(0, 8)}`,
            userRef: uRef,
            expectedCondition: "Fully refunded subscription revoked ('cancelled')",
            actualCondition: "Payment marked 'refunded' while subscription still 'active'",
            differencePaise: payPaise.toString(),
            detectedAt: toIsoSafe(p.created_at),
          },
          pId
        );
      }
    }

    // Check subscriptions for activation without payment & duplicate active subscriptions
    const activeSubsByUser = new Map<string, any[]>();
    for (const s of subRows) {
      const sId = String(s.id);
      const sStatus = String(s.status || "").toLowerCase();
      const sPrice = parseAmountToPaise(s.price ?? 0) ?? 0n;
      const uRef = s.user_id ? `usr_${String(s.user_id).slice(0, 8)}` : null;

      if (sStatus === "active" && sPrice > 0n && !paidPaymentSubIds.has(sId)) {
        pushAlert({
          code: "ACTIVATION_WITHOUT_VERIFIED_PAYMENT",
          severity: "critical",
          entityType: "subscription",
          recordRef: `sub:${sId.slice(0, 8)}`,
          userRef: uRef,
          expectedCondition: "Active paid subscription backed by verified paid payment",
          actualCondition: `Subscription active (price=${sPrice.toString()} paise) with no paid payment link`,
          differencePaise: sPrice.toString(),
          detectedAt: toIsoSafe(s.created_at),
        });
      }

      if (SubscriptionLifecycleStateMachine.isEntitlementActive(s, new Date(nowMs)) && sStatus === "active") {
        const list = activeSubsByUser.get(String(s.user_id)) || [];
        list.push(s);
        activeSubsByUser.set(String(s.user_id), list);
      }
    }

    let duplicateActiveSubsCount = 0;
    for (const [uid, list] of activeSubsByUser.entries()) {
      if (list.length > 1) {
        duplicateActiveSubsCount++;
        pushAlert({
          code: "DUPLICATE_ACTIVE_SUBSCRIPTION",
          severity: "critical",
          entityType: "subscription",
          recordRef: `user:${uid.slice(0, 8)}`,
          userRef: `usr_${uid.slice(0, 8)}`,
          expectedCondition: "At most 1 concurrent active subscription per user",
          actualCondition: `${list.length} active concurrent subscriptions detected`,
          differencePaise: "0",
          detectedAt,
        });
      }
    }

    // Check recurring subscription mapping consistency
    for (const rzp of rzpSubRows) {
      const linkedSub = rzp.subscription_id ? subById.get(String(rzp.subscription_id)) : null;
      if (linkedSub && String(linkedSub.user_id) !== String(rzp.user_id)) {
        pushAlert({
          code: "RENEWAL_PAYMENT_MISMATCH",
          severity: "critical",
          entityType: "renewal",
          recordRef: `rzp_sub:${String(rzp.razorpay_subscription_id).slice(0, 16)}`,
          userRef: `usr_${String(rzp.user_id).slice(0, 8)}`,
          expectedCondition: "razorpay_subscriptions.user_id matches user_subscriptions.user_id",
          actualCondition: "Cross-user mismatch between recurring mandate and subscription",
          differencePaise: "0",
          detectedAt,
        });
      }
    }

    for (const rf of reconFindingRows) {
      pushAlert({
        code: "OPEN_PAYMENT_RECON_FINDING",
        severity: "warning",
        entityType: "payment",
        recordRef: `recon:${String(rf.id).slice(0, 8)}`,
        userRef: null,
        expectedCondition: String(rf.expected_state || "Consistent state"),
        actualCondition: `${String(rf.discrepancy_type)}: ${String(rf.actual_state || "unresolved")}`,
        differencePaise: "0",
        detectedAt: toIsoSafe(rf.detected_at),
      });
    }

    // Build Payment Lifecycle rows (masked PII, safe gateway refs)
    const lifecycleRows: PaymentLifecycleSummaryRowDto[] = paymentRows.map((p) => {
      const pId = String(p.id);
      const sub = p.subscription_id ? subById.get(String(p.subscription_id)) : null;
      const pTransitions = transitionsByPaymentId.get(pId) || [];
      const pRefunds = refundsByPaymentId.get(pId) || [];
      const codes = Array.from(paymentAlertCodesMap.get(pId) || []);

      const hasFailedAlert = alerts.some(
        (a) =>
          codes.includes(a.code) && (a.severity === "critical" || a.severity === "warning")
      );

      return {
        id: pId,
        orderRef: p.gateway_order_id ? String(p.gateway_order_id) : `ord_${pId.slice(0, 8)}`,
        gatewayPaymentRef: p.gateway_payment_id ? String(p.gateway_payment_id) : null,
        gateway: String(p.gateway || "unknown"),
        userRef: `usr_${String(p.user_id || "").slice(0, 8)}`,
        maskedEmail: maskEmailForFinancialOps(p.user_email),
        subscriptionId: p.subscription_id ? String(p.subscription_id) : null,
        subscriptionStatus: sub?.status ? String(sub.status) : null,
        amountPaise: (parseAmountToPaise(p.amount) ?? 0n).toString(),
        currency: String(p.currency || "INR"),
        paymentStatus: String(p.status || "created"),
        latestTransitionState: pTransitions[0]?.to_status ? String(pTransitions[0].to_status) : null,
        transitionCount: pTransitions.length,
        refundStatus: pRefunds[0]?.status ? String(pRefunds[0].status) : null,
        recoveryStatus: !present.has("user_subscriptions")
          ? "NOT_VERIFIED"
          : hasFailedAlert
            ? "FAILED"
            : "PASSED",
        alertCodes: codes,
        createdAt: toIsoSafe(p.created_at),
        paidAt: p.paid_at ? toIsoSafe(p.paid_at) : null,
      };
    });

    const filteredPayments = lifecycleRows.filter((row) => {
      if (statusFilter !== "all" && row.paymentStatus.toLowerCase() !== statusFilter) {
        return false;
      }
      if (codeFilter !== "all" && !row.alertCodes.includes(codeFilter)) {
        return false;
      }
      if (fromMs !== null && toMs !== null) {
        const ms = new Date(row.createdAt).getTime();
        if (Number.isNaN(ms) || ms < fromMs || ms >= toMs) return false;
      }
      if (searchLower) {
        const hay = `${row.orderRef} ${row.gatewayPaymentRef || ""} ${row.userRef} ${row.gateway} ${row.paymentStatus}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

    const filteredAlerts = alerts.filter((a) => {
      if (severityFilter !== "all" && a.severity !== severityFilter) return false;
      if (codeFilter !== "all" && a.code !== codeFilter) return false;
      if (fromMs !== null && toMs !== null) {
        const ms = new Date(a.detectedAt).getTime();
        if (Number.isNaN(ms) || ms < fromMs || ms >= toMs) return false;
      }
      if (searchLower) {
        const hay = `${a.code} ${a.recordRef} ${a.actualCondition}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

    const total = filteredPayments.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const pagedPayments = filteredPayments.slice(offset, offset + limit);

    const webhookTimeline: WebhookTimelineRowDto[] = webhookRows.slice(0, 50).map((wh) => {
      const job = jobByEventId.get(String(wh.event_id));
      return {
        eventId: String(wh.event_id),
        eventType: String(wh.event_type || "unknown"),
        signatureValid: Boolean(wh.signature_valid),
        processed: Boolean(wh.processed),
        jobStatus: job?.status ? String(job.status) : null,
        attemptCount: Number(wh.attempt_count || job?.attempt_count || 1),
        hasError: Boolean(wh.error_message || job?.last_error),
        receivedAt: toIsoSafe(wh.received_at),
        processedAt: wh.processed_at ? toIsoSafe(wh.processed_at) : null,
      };
    });

    const criticalCount = alerts.filter((a) => a.severity === "critical").length;
    const warningCount = alerts.filter((a) => a.severity === "warning").length;

    const overallStatus: BillingVerificationStatus =
      !present.has("payments") || !present.has("user_subscriptions")
        ? "NOT_VERIFIED"
        : criticalCount > 0 || warningCount > 0
          ? "FAILED"
          : "PASSED";

    return {
      generatedAt: detectedAt,
      readOnly: true,
      autoRepairPerformed: false,
      manualMutationsBlocked: true,
      summary: {
        overallStatus,
        automatedRecoveryStatus: "BLOCKED",
        paymentsChecked: paymentRows.length,
        subscriptionsChecked: subRows.length,
        webhooksChecked: webhookRows.length,
        transitionsChecked: transitionRows.length,
        refundsChecked: refundRows.length,
        stuckPendingCount,
        missingWebhookCount,
        failedPaymentsCount,
        uncertainPaymentsCount,
        duplicateActiveSubsCount,
        openAlertsCount: alerts.length,
        criticalCount,
        warningCount,
      },
      appliedFilters: {
        status: statusFilter,
        severity: severityFilter,
        code: codeFilter,
        from: filters.from || null,
        to: filters.to || null,
        search: searchFilter,
        page,
        limit,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      alerts: filteredAlerts.slice(0, 100),
      paymentLifecycles: pagedPayments,
      webhookTimeline,
      unavailableData: Array.from(new Set(unavailableData)),
    };
  }
}
