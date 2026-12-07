// backend/src/services/subscription-lifecycle-state-machine.service.ts
import crypto from "crypto";
import { parseAmountToPaise } from "./billing-invoice-integrity.service";

export const CANONICAL_SUBSCRIPTION_STATUSES = [
  "pending",
  "active",
  "grace_period",
  "renewal_pending",
  "cancel_at_period_end",
  "paused",
  "suspended",
  "expired",
  "cancelled",
] as const;

export type CanonicalSubscriptionStatus = (typeof CANONICAL_SUBSCRIPTION_STATUSES)[number];

export const TERMINAL_SUBSCRIPTION_STATUSES: ReadonlySet<CanonicalSubscriptionStatus> = new Set([
  "expired",
  "cancelled",
]);

export type SubscriptionTransitionTrigger =
  | "checkout_created"
  | "payment_verified"
  | "webhook_order_paid"
  | "webhook_payment_captured"
  | "webhook_subscription_activated"
  | "webhook_subscription_charged"
  | "payment_failed_grace"
  | "grace_expired"
  | "user_cancel_at_period_end"
  | "cron_expire"
  | "cron_cancel_at_period_end"
  | "webhook_subscription_halted"
  | "webhook_subscription_cancelled"
  | "webhook_subscription_completed"
  | "full_refund_processed"
  | "upgrade_superseded"
  | "admin_suspend"
  | "admin_reactivate"
  | "pause_requested";

export const SUBSCRIPTION_ALLOWED_TRANSITIONS: Record<
  CanonicalSubscriptionStatus,
  readonly CanonicalSubscriptionStatus[]
> = {
  pending: ["active", "grace_period", "expired", "cancelled"],
  active: [
    "active", // Idempotent renewal period extension
    "grace_period",
    "renewal_pending",
    "cancel_at_period_end",
    "paused",
    "suspended",
    "expired",
    "cancelled",
  ],
  grace_period: ["active", "expired", "cancelled", "suspended"],
  renewal_pending: ["active", "grace_period", "cancel_at_period_end", "expired", "cancelled"],
  cancel_at_period_end: ["active", "cancelled", "expired", "suspended"],
  paused: ["active", "expired", "cancelled"],
  suspended: ["active", "expired", "cancelled"],
  expired: [], // Terminal: cannot be reactivated by stale webhooks or verify retries
  cancelled: [], // Terminal: cannot be reactivated by stale webhooks or verify retries
};

const CALLBACK_TRIGGERS: ReadonlySet<SubscriptionTransitionTrigger> = new Set([
  "payment_verified",
  "webhook_order_paid",
  "webhook_payment_captured",
  "webhook_subscription_activated",
  "webhook_subscription_charged",
  "payment_failed_grace",
]);

export class WebhookSecurityError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode = 401, code = "WEBHOOK_SECURITY_ERROR") {
    super(message);
    this.name = "WebhookSecurityError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class SubscriptionLifecycleError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode = 409, code = "INVALID_SUBSCRIPTION_TRANSITION") {
    super(message);
    this.name = "SubscriptionLifecycleError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface TransitionValidationResult {
  allowed: boolean;
  code: string;
  reason: string;
  isNoOp: boolean;
}

export class SubscriptionLifecycleStateMachine {
  public static isCanonicalStatus(status: unknown): status is CanonicalSubscriptionStatus {
    if (typeof status !== "string") return false;
    return (CANONICAL_SUBSCRIPTION_STATUSES as readonly string[]).includes(status.trim().toLowerCase());
  }

  public static isTerminalStatus(status: unknown): boolean {
    if (typeof status !== "string") return false;
    return TERMINAL_SUBSCRIPTION_STATUSES.has(status.trim().toLowerCase() as CanonicalSubscriptionStatus);
  }

  public static isEntitlementActive(
    sub: {
      status?: string | null;
      starts_at?: string | Date | null;
      ends_at?: string | Date | null;
      grace_period_end?: string | Date | null;
    },
    now: Date = new Date()
  ): boolean {
    const status = String(sub.status || "").trim().toLowerCase();
    if (!status) return false;

    if (status === "grace_period") {
      if (!sub.grace_period_end) return false;
      const gEnd = new Date(sub.grace_period_end);
      return !Number.isNaN(gEnd.getTime()) && gEnd.getTime() > now.getTime();
    }

    if (status !== "active" && status !== "cancel_at_period_end") {
      return false;
    }

    if (sub.starts_at) {
      const starts = new Date(sub.starts_at);
      if (!Number.isNaN(starts.getTime()) && starts.getTime() > now.getTime()) {
        return false;
      }
    }

    if (!sub.ends_at) return false;
    const ends = new Date(sub.ends_at);
    return !Number.isNaN(ends.getTime()) && ends.getTime() > now.getTime();
  }

  /**
   * Validates any subscription lifecycle transition against canonical state rules
   * and stale callback / terminal reactivation guards.
   */
  public static validateTransition(params: {
    currentStatus: string;
    targetStatus: string;
    trigger: SubscriptionTransitionTrigger;
    now?: Date;
    endsAt?: string | Date | null;
  }): TransitionValidationResult {
    const current = String(params.currentStatus || "").trim().toLowerCase() as CanonicalSubscriptionStatus;
    const target = String(params.targetStatus || "").trim().toLowerCase() as CanonicalSubscriptionStatus;
    const now = params.now || new Date();

    if (!this.isCanonicalStatus(current) || !this.isCanonicalStatus(target)) {
      return {
        allowed: false,
        code: "NON_CANONICAL_SUBSCRIPTION_STATUS",
        reason: `Unsupported subscription status transition '${params.currentStatus}' -> '${params.targetStatus}'.`,
        isNoOp: false,
      };
    }

    if (current === target && target !== "active") {
      return {
        allowed: true,
        code: "IDEMPOTENT_NO_OP",
        reason: `Subscription is already in state '${target}'.`,
        isNoOp: true,
      };
    }

    // Block terminal states from ANY reactivation, including stale gateway callbacks
    if (this.isTerminalStatus(current)) {
      if (current === target) {
        return {
          allowed: true,
          code: "IDEMPOTENT_TERMINAL_NO_OP",
          reason: `Subscription remains in terminal state '${current}'.`,
          isNoOp: true,
        };
      }
      const prefix = CALLBACK_TRIGGERS.has(params.trigger)
        ? "STALE_CALLBACK_REJECTED"
        : "TERMINAL_SUBSCRIPTION_STATE";
      return {
        allowed: false,
        code: prefix,
        reason: `Terminal subscription status '${current}' cannot transition to '${target}' via '${params.trigger}'.`,
        isNoOp: false,
      };
    }

    // Stale webhook activation must not re-activate a subscription whose validity already expired
    if (
      params.trigger === "webhook_subscription_activated" &&
      target === "active" &&
      params.endsAt &&
      current !== "pending"
    ) {
      const endsDate = new Date(params.endsAt);
      if (!Number.isNaN(endsDate.getTime()) && endsDate.getTime() <= now.getTime()) {
        return {
          allowed: false,
          code: "STALE_EXPIRED_PERIOD_ACTIVATION",
          reason: "Cannot reactivate subscription whose billing period end timestamp has already elapsed.",
          isNoOp: false,
        };
      }
    }

    // Cancelling via scheduled cancel_at_period_end cannot reactivate simply via stale payment failure grace
    if (current === "cancel_at_period_end" && params.trigger === "webhook_subscription_activated") {
      return {
        allowed: false,
        code: "CANCEL_SCHEDULED_PROTECTED",
        reason: "Scheduled cancel_at_period_end cannot be cleared by webhook_subscription_activated.",
        isNoOp: false,
      };
    }

    const allowedTargets = SUBSCRIPTION_ALLOWED_TRANSITIONS[current] || [];
    if (!allowedTargets.includes(target)) {
      return {
        allowed: false,
        code: "INVALID_SUBSCRIPTION_TRANSITION",
        reason: `Transition '${current}' -> '${target}' is not permitted for trigger '${params.trigger}'.`,
        isNoOp: false,
      };
    }

    return {
      allowed: true,
      code: current === target ? "IDEMPOTENT_RENEWAL" : "TRANSITION_ALLOWED",
      reason: `Transition '${current}' -> '${target}' allowed for '${params.trigger}'.`,
      isNoOp: false,
    };
  }

  public static assertTransitionAllowed(params: {
    currentStatus: string;
    targetStatus: string;
    trigger: SubscriptionTransitionTrigger;
    now?: Date;
    endsAt?: string | Date | null;
  }): TransitionValidationResult {
    const check = this.validateTransition(params);
    if (!check.allowed) {
      throw new SubscriptionLifecycleError(check.reason, 409, check.code);
    }
    return check;
  }

  /**
   * Constant-time HMAC-SHA256 verification failing closed on missing secret or malformed signature.
   */
  public static verifyHmacSha256TimingSafe(
    payload: string | Buffer,
    providedSignature: string | undefined | null,
    secret: string | undefined | null
  ): boolean {
    if (!secret || !secret.trim()) {
      return false;
    }
    if (!providedSignature || typeof providedSignature !== "string") {
      return false;
    }

    const cleanProvided = providedSignature.trim();
    if (!/^[0-9a-f]{64}$/i.test(cleanProvided)) {
      return false;
    }

    const expectedHex = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    const a = Buffer.from(expectedHex.toLowerCase(), "utf8");
    const b = Buffer.from(cleanProvided.toLowerCase(), "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  /**
   * Authoritative integer-paise & currency validation between gateway callback payloads and DB records.
   */
  public static validateGatewayAmountAndCurrency(params: {
    gatewayAmountPaise?: unknown;
    gatewayCurrency?: unknown;
    expectedAmountValue: unknown;
    expectedCurrency?: unknown;
  }): {
    valid: boolean;
    code?: "AMOUNT_MISMATCH" | "CURRENCY_MISMATCH" | "INVALID_GATEWAY_AMOUNT";
    expectedPaise: bigint | null;
    gatewayPaise: bigint | null;
    reason?: string;
  } {
    const expectedCurrency = String(params.expectedCurrency || "INR").trim().toUpperCase();
    const actualCurrency =
      params.gatewayCurrency !== undefined && params.gatewayCurrency !== null
        ? String(params.gatewayCurrency).trim().toUpperCase()
        : expectedCurrency;

    if (actualCurrency !== "INR" || actualCurrency !== expectedCurrency) {
      return {
        valid: false,
        code: "CURRENCY_MISMATCH",
        expectedPaise: parseAmountToPaise(params.expectedAmountValue),
        gatewayPaise: null,
        reason: `Gateway currency '${actualCurrency}' does not match expected '${expectedCurrency}'.`,
      };
    }

    const expectedPaise = parseAmountToPaise(params.expectedAmountValue);
    if (expectedPaise === null || expectedPaise < 0n) {
      return {
        valid: false,
        code: "INVALID_GATEWAY_AMOUNT",
        expectedPaise,
        gatewayPaise: null,
        reason: "Internal payment record has invalid non-decimal amount.",
      };
    }

    if (params.gatewayAmountPaise === undefined || params.gatewayAmountPaise === null) {
      return {
        valid: true,
        expectedPaise,
        gatewayPaise: null,
      };
    }

    const rawGatewayNum = Number(params.gatewayAmountPaise);
    if (!Number.isSafeInteger(rawGatewayNum) || rawGatewayNum < 0) {
      return {
        valid: false,
        code: "INVALID_GATEWAY_AMOUNT",
        expectedPaise,
        gatewayPaise: null,
        reason: `Gateway amount must be a non-negative integer in paise (received: ${String(params.gatewayAmountPaise)}).`,
      };
    }

    const gatewayPaise = BigInt(rawGatewayNum);
    if (gatewayPaise !== expectedPaise) {
      return {
        valid: false,
        code: "AMOUNT_MISMATCH",
        expectedPaise,
        gatewayPaise,
        reason: `Gateway amount ${gatewayPaise.toString()} paise does not match canonical payment ${expectedPaise.toString()} paise.`,
      };
    }

    return {
      valid: true,
      expectedPaise,
      gatewayPaise,
    };
  }
}
