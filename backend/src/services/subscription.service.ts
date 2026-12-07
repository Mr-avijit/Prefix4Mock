// src/services/subscription.service.ts
import { getAdminClient } from '../config/supabase';
import { getRazorpayClient } from '../config/razorpay';
import { CouponService } from './coupon.service';
import { PaymentAttributionService } from './payment-attribution.service';
import { RefundReversalService } from './refund-reversal.service';
import { MathGuard } from './mathguard.service';
import { EntitlementService } from './entitlement.service';
import { MinorSubscriptionEligibilityService } from './minor-subscription-eligibility.service';
import { MockPaymentProvider } from './mock-payment-provider.service';
import { PaymentLifecycleService } from './payment-lifecycle.service';
import { PaymentIdempotencyService } from './payment-idempotency.service';
import {
  SubscriptionLifecycleError,
  SubscriptionLifecycleStateMachine,
  WebhookSecurityError,
} from './subscription-lifecycle-state-machine.service';
import { parseAmountToPaise } from './billing-invoice-integrity.service';
import crypto from 'crypto';

export interface PlanDuration {
  id: string;
  plan_id: string;
  duration_type: string;
  original_price: number;
  discount_price: number;
  discount_percent: number;
  offer_label: string | null;
  is_best_value: boolean;
  is_popular: boolean;
  auto_renew_supported: boolean;
  auto_renew_default: boolean;
  razorpay_plan_id: string | null;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  code: string;
  description: string | null;
  price: number;
  currency: string;
  duration_days: number;
  status: 'active' | 'draft' | 'disabled';
  visibility: string;
  accent_color: string;
  is_popular: boolean;
  is_recommended: boolean;
  visibility_type: string;
  education_type: string | null;
  school_class: string | null;
  permissions: string[];
  allowed_coupons: string[];
  is_archived: boolean;
  display_order: number;
}

export class SubscriptionService {
  public static readonly BILLING_GRACE_PERIOD_HOURS = 24;
  public static readonly BILLING_GRACE_PERIOD_MS = 24 * 60 * 60 * 1000;

  /**
   * Authoritative Payment Failure Handler.
   * Starts a deterministic 24-hour billing grace period based on the original qualifying payment failure timestamp.
   * Idempotent: Repeated webhooks, retries, background jobs, or frontend refreshes NEVER reset the grace period timer.
   * Out-of-order safe: If payment has already been marked paid/captured, failure event is safely ignored.
   */
  static async handlePaymentFailure(params: {
    gatewayOrderId?: string | null;
    gatewayPaymentId?: string | null;
    subscriptionId?: string | null;
    userId?: string | null;
    failureReason?: string | null;
    errorCode?: string | null;
    eventTimestamp?: string | number | Date | null;
  }): Promise<{
    success: boolean;
    subscriptionId?: string;
    gracePeriodStarted: boolean;
    gracePeriodEnd?: string;
    status: string;
    reason?: string;
  }> {
    const supabase = getAdminClient();
    const now = new Date();

    // 1. Resolve payment record if gatewayOrderId or gatewayPaymentId is provided
    let pRecord: any = null;
    if (params.gatewayOrderId) {
      const { data } = await supabase
        .from('payments')
        .select('*')
        .eq('gateway_order_id', params.gatewayOrderId)
        .maybeSingle();
      pRecord = data;
    } else if (params.gatewayPaymentId) {
      const { data } = await supabase
        .from('payments')
        .select('*')
        .eq('gateway_payment_id', params.gatewayPaymentId)
        .maybeSingle();
      pRecord = data;
    }

    // 2. Out-of-order check: If payment was already paid or captured, do NOT downgrade subscription!
    if (pRecord && (pRecord.status === 'paid' || pRecord.status === 'captured')) {
      return {
        success: true,
        subscriptionId: pRecord.subscription_id,
        gracePeriodStarted: false,
        status: 'ignored_already_paid',
        reason: 'Payment was already confirmed as paid/captured. Failure event ignored to prevent race downgrade.',
      };
    }

    // 3. Resolve target subscription
    const targetSubId = pRecord?.subscription_id || params.subscriptionId;
    let targetUserId = pRecord?.user_id || params.userId;

    let sub: any = null;
    if (targetSubId) {
      const { data } = await supabase
        .from('user_subscriptions')
        .select('*, subscription_plans(*)')
        .eq('id', targetSubId)
        .maybeSingle();
      sub = data;
      if (sub && !targetUserId) {
        targetUserId = sub.user_id;
      }
    }

    // 4. Update payments table if record found
    if (pRecord) {
      const existingMeta = (pRecord.metadata && typeof pRecord.metadata === 'object') ? pRecord.metadata : {};
      const retryCount = (Number(existingMeta.retry_count) || 0) + 1;
      await supabase
        .from('payments')
        .update({
          status: 'failed',
          metadata: {
            ...existingMeta,
            failure_reason: params.failureReason || 'Payment declined by gateway',
            error_code: params.errorCode || null,
            failed_at: now.toISOString(),
            retry_count: retryCount,
            last_retry_at: now.toISOString(),
          },
          updated_at: now.toISOString(),
        })
        .eq('id', pRecord.id);
    }

    if (!sub) {
      return {
        success: true,
        gracePeriodStarted: false,
        status: 'payment_failed_no_subscription',
        reason: 'Payment failure recorded, but no associated subscription found.',
      };
    }

    // 4b. State Machine Guard: Never reopen terminal expired/cancelled subscriptions into grace_period
    if (SubscriptionLifecycleStateMachine.isTerminalStatus(sub.status)) {
      await supabase.from('subscription_audit_logs').insert({
        user_id: targetUserId,
        subscription_id: sub.id,
        action: 'payment_failure_ignored_terminal_subscription',
        details: `Payment failure recorded while subscription remained terminal (${sub.status}). Terminal state preserved.`,
      });
      return {
        success: true,
        subscriptionId: sub.id,
        gracePeriodStarted: false,
        status: `ignored_terminal_${sub.status}`,
        reason: `Subscription is already terminal (${sub.status}) and cannot re-enter grace_period.`,
      };
    }

    // 5. Authoritative Failure Timestamp & 24-Hour Grace Period Calculation
    const failureTime = params.eventTimestamp ? new Date(params.eventTimestamp) : now;
    let gracePeriodEnd: Date;
    let gracePeriodStarted = false;

    // CRITICAL TIMESTAMP RULE: If subscription is ALREADY in grace_period and has a grace_period_end,
    // NEVER extend or reset the timer!
    if (sub.status === 'grace_period' && sub.grace_period_end) {
      gracePeriodEnd = new Date(sub.grace_period_end);
      gracePeriodStarted = false;
    } else {
      gracePeriodEnd = new Date(failureTime.getTime() + this.BILLING_GRACE_PERIOD_MS);
      gracePeriodStarted = true;
    }

    // 6. Persist subscription grace state
    await supabase
      .from('user_subscriptions')
      .update({
        status: 'grace_period',
        payment_status: 'failed',
        grace_period_end: gracePeriodEnd.toISOString(),
        updated_at: now.toISOString(),
      })
      .eq('id', sub.id);

    // 7. Insert audit log
    await supabase.from('subscription_audit_logs').insert({
      user_id: targetUserId,
      subscription_id: sub.id,
      action: gracePeriodStarted ? 'billing_grace_period_started' : 'billing_grace_period_retained',
      details: `Payment failure recorded. 24-hour grace period ${gracePeriodStarted ? 'started' : 'retained'}. Deadline: ${gracePeriodEnd.toISOString()}. Failure reason: ${params.failureReason || 'Declined'}.`,
    });

    return {
      success: true,
      subscriptionId: sub.id,
      gracePeriodStarted,
      gracePeriodEnd: gracePeriodEnd.toISOString(),
      status: 'grace_period',
    };
  }

  /**
   * Fetch active subscription settings.
   */
  static async getSettings() {
    const supabase = getAdminClient();
    const { data, error } = await supabase
      .from('system_settings')
      .select('key, value');

    if (error) throw error;

    const settings: Record<string, any> = {
      enable_subscription_system: true,
      allow_trial_plans: true,
      auto_renewal: false,
      grace_period: 3,
      gst: 18,
      currency: 'INR',
      invoice_prefix: 'PRFX',
      upgrade_policy: 'prorated',
      razorpay_enabled: true,
      razorpay_mode: 'test'
    };

    if (data) {
      data.forEach(item => {
        let val = item.value;
        if (typeof val === 'string') {
          try { val = JSON.parse(val); } catch {}
        }
        settings[item.key] = val;
      });
    }

    // ── Mode Mismatch Detection ──
    // Detect when RAZORPAY_KEY_ID prefix doesn't match razorpay_mode in system_settings.
    // This is purely informational — env keys are always authoritative.
    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const envMode = keyId.startsWith('rzp_live_') ? 'live' : keyId.startsWith('rzp_test_') ? 'test' : 'unknown';
    const dbMode = settings.razorpay_mode as string;
    settings._razorpay_env_mode = envMode;
    settings._razorpay_mode_mismatch = (envMode !== 'unknown' && dbMode !== 'unknown' && envMode !== dbMode);

    return settings;
  }

  /**
   * Get user's active subscription entitlement.
   * Authoritatively delegates to EntitlementService to guarantee zero conflicting entitlement logic
   * and eliminates legacy hardcoded 14-day calculations.
   */
  static async getSubscriptionEntitlement(userId: string) {
    return EntitlementService.getAuthoritativeSubscriptionEntitlement(userId);
  }

  /**
   * Save system settings.
   */
  static async updateSettings(settingsData: Record<string, any>) {
    const supabase = getAdminClient();
    for (const [key, value] of Object.entries(settingsData)) {
      const { error } = await supabase
        .from('system_settings')
        .upsert({
          key,
          value,
          is_public: true,
          updated_at: new Date().toISOString()
        }, { onConflict: 'key' });

      if (error) throw error;
    }
    return { success: true };
  }

  /**
   * Get target plan duration hierarchy value.
   */
  private static getDurationWeight(durationType: string): number {
    switch (durationType.toLowerCase()) {
      case 'lifetime': return 5;
      case '12m': return 4;
      case '6m': return 3;
      case '3m': return 2;
      case '1m': return 1;
      default: return 0;
    }
  }

  /**
   * Calculate proration credit for immediate upgrades.
   */
  static async calculateProration(userId: string, newPlanId: string) {
    const supabase = getAdminClient();
    
    // Find current active subscription
    const { data: activeSub } = await supabase
      .from('user_subscriptions')
      .select('id, starts_at, ends_at, price, plan_id')
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle();

    if (!activeSub || !activeSub.ends_at) {
      return { creditOffset: 0.00, remainingDays: 0, originalPrice: 0.00 };
    }

    // Do not allow proration credits if upgrading to the same plan
    if (activeSub.plan_id === newPlanId) {
      return { creditOffset: 0.00, remainingDays: 0, originalPrice: Number(activeSub.price) };
    }

    const start = new Date(activeSub.starts_at).getTime();
    const end = new Date(activeSub.ends_at).getTime();
    const now = Math.min(Date.now(), end);

    const totalDuration = end - start;
    const remainingDuration = end - now;

    if (totalDuration <= 0 || remainingDuration <= 0) {
      return { creditOffset: 0.00, remainingDays: 0, originalPrice: Number(activeSub.price) };
    }

    const originalPrice = Number(activeSub.price);
    const prorationFraction = remainingDuration / totalDuration;
    let creditOffset = originalPrice * prorationFraction;

    // Safety checks
    creditOffset = Math.max(0.00, Math.min(originalPrice, Number(creditOffset.toFixed(2))));
    const remainingDays = Math.max(0, Math.ceil(remainingDuration / (1000 * 60 * 60 * 24)));

    return {
      creditOffset,
      remainingDays,
      originalPrice
    };
  }

  /**
   * Enforces rules and creates a Razorpay payment order or subscription checkout.
   */
  static async createCheckoutOrder(params: {
    userId: string;
    planId: string;
    durationType: string;
    couponCode?: string;
    autoRenew?: boolean;
    ipAddress?: string;
    idempotencyKey?: string;
    provider?: 'mock' | 'razorpay';
  }) {
    const supabase = getAdminClient();
    const { userId, planId, durationType, couponCode, autoRenew = false, ipAddress, idempotencyKey, provider } = params;

    // 0. Phase 7: Server-Authoritative Minor Subscription & Guardian Consent Check
    const eligibility = await MinorSubscriptionEligibilityService.evaluateCheckoutEligibility(userId);
    if (!eligibility.canCheckout) {
      return {
        success: false,
        code: eligibility.restrictionCode || 'GUARDIAN_CONSENT_REQUIRED',
        message: eligibility.restrictionMessage || 'Guardian authorization is required before checkout.',
        ageClassification: eligibility.ageClassification,
        guardianWorkflowStatus: eligibility.guardianWorkflowStatus,
      };
    }

    // 0.1 Phase 8: Idempotency Reservation
    if (idempotencyKey) {
      const idemp = await PaymentIdempotencyService.reserve({
        key: idempotencyKey,
        resourceType: 'checkout_order',
        payload: {
          userId,
          planId,
          durationType,
          couponCode,
          autoRenew
        }
      });

      if (!idemp.canProceed) {
        if (idemp.isDuplicate && idemp.cachedResponse) {
          return idemp.cachedResponse;
        }
        if (idemp.isConcurrent) {
          return {
            success: false,
            code: 'CONCURRENT_REQUEST_IN_PROGRESS',
            message: 'A checkout order for this request is currently being generated.'
          };
        }
        if (idemp.code === 'IDEMPOTENCY_KEY_MISMATCH') {
          return {
            success: false,
            code: 'IDEMPOTENCY_KEY_MISMATCH',
            message: 'Idempotency key was reused with different parameters.'
          };
        }
      }
    }

    // 1. Fetch Plan & Durations
    const { data: plan } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('id', planId)
      .eq('is_archived', false)
      .maybeSingle();

    if (!plan) {
      return { success: false, message: 'Pricing plan not found or is currently archived.' };
    }

    const { data: duration } = await supabase
      .from('subscription_plan_durations')
      .select('*')
      .eq('plan_id', planId)
      .eq('duration_type', durationType)
      .maybeSingle();

    if (!duration) {
      return { success: false, message: 'The specified plan duration type is invalid.' };
    }

    // 2. Fetch User & Current active subscription
    const { data: userProfile } = await supabase
      .from('users')
      .select('id, user_roles(roles(code))')
      .eq('id', userId)
      .single() as any;

    const joinedRole = Array.isArray(userProfile?.user_roles) ? userProfile.user_roles[0]?.roles : userProfile?.user_roles?.roles;
    const userRole = (joinedRole as any)?.code || 'student';

    // Verify visibility restrictions
    if (plan.visibility_type !== 'both' && plan.visibility_type !== userRole) {
      return { success: false, message: `This plan is restricted to ${plan.visibility_type} users only.` };
    }

    const { data: activeSub } = await supabase
      .from('user_subscriptions')
      .select('*, subscription_plans(*)')
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle();

    let purchaseType: 'NEW' | 'RENEWAL' | 'UPGRADE' = 'NEW';
    let prorationCredit = 0.00;

    if (activeSub) {
      if (activeSub.plan_id === planId) {
        // If the exact same active plan + duration, and outside the 30-day early renewal window, block order
        if (activeSub.duration_type === durationType && activeSub.ends_at) {
          const expirationTime = new Date(activeSub.ends_at).getTime();
          const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;
          if (expirationTime - Date.now() > thirtyDaysInMs) {
            return {
              success: false,
              code: 'SAME_PLAN_DURATION_ACTIVE',
              message: 'You already have an active subscription to this plan for the same duration.'
            };
          }
        }

        purchaseType = 'RENEWAL';
        
        // Renewal window check: Must be within 30 days of expiration
        if (activeSub.ends_at) {
          const expirationTime = new Date(activeSub.ends_at).getTime();
          const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;
          if (expirationTime - Date.now() > thirtyDaysInMs) {
            return {
              success: false,
              message: 'Early renewals are only allowed within 30 days of subscription expiration.'
            };
          }
        }
      } else {
        // ── Duration Downgrade Protection ──
        const currentWeight = this.getDurationWeight(activeSub.duration_type);
        const targetWeight = this.getDurationWeight(durationType);

        if (targetWeight < currentWeight) {
          return {
            success: false,
            code: 'PLAN_DOWNGRADE_NOT_ALLOWED',
            message: 'Downgrading your current subscription duration is not allowed during the active billing cycle.'
          };
        }

        // ── Plan-Tier Downgrade Protection ──
        // Uses tier_rank column on subscription_plans (0020 migration).
        // A lower tier_rank means a lower plan tier. Block if target < current.
        const { data: currentPlanMeta } = await supabase
          .from('subscription_plans')
          .select('tier_rank')
          .eq('id', activeSub.plan_id)
          .maybeSingle();

        const { data: targetPlanMeta } = await supabase
          .from('subscription_plans')
          .select('tier_rank')
          .eq('id', planId)
          .maybeSingle();

        const currentTierRank = Number(currentPlanMeta?.tier_rank ?? 0);
        const targetTierRank = Number(targetPlanMeta?.tier_rank ?? 0);

        // Only block if both ranks are explicitly set (non-zero) and target is lower
        if (currentTierRank > 0 && targetTierRank > 0 && targetTierRank < currentTierRank) {
          return {
            success: false,
            code: 'PLAN_DOWNGRADE_NOT_ALLOWED',
            message: 'Downgrading your current subscription plan is not allowed during the active billing cycle.'
          };
        }

        purchaseType = 'UPGRADE';
        // Calculate proration credit for immediate upgrades
        const prorationResult = await this.calculateProration(userId, planId);
        prorationCredit = prorationResult.creditOffset;
      }
    }

    // 3. Discount & Total calculations
    const basePrice = Number(duration.discount_price);
    let discount = 0.00;
    let couponId: string | null = null;

    if (couponCode) {
      const couponVal = await CouponService.validateCoupon(couponCode, planId, userId);
      if (!couponVal.valid) {
        return { success: false, message: couponVal.message || 'Coupon code validation failed.' };
      }
      discount = (couponVal as any).pricing?.discount || (couponVal as any).data?.discount || 0.00;
      couponId = (couponVal as any).pricing?.coupon_id || (couponVal as any).data?.coupon_id || null;
    }

    // Authoritative server-side price calculations
    let netPayable = basePrice - discount - prorationCredit;
    netPayable = Math.max(0.00, Number(netPayable.toFixed(2)));

    const sysSettings = await this.getSettings();
    const gstPercent = Number(sysSettings.gst || 18);
    const calculatedBase = netPayable / (1 + (gstPercent / 100));
    const calculatedGst = netPayable - calculatedBase;

    const roundedBase = Number(calculatedBase.toFixed(2));
    const roundedGst = Number((netPayable - roundedBase).toFixed(2));

    // 4. Handle ₹0.00 Zero-Payment Bypass Flow
    if (netPayable === 0.00) {
      // Direct Database-level activation
      const now = new Date();
      let startsAt = now;
      
      // If same plan renewal, extend from old expiry
      if (purchaseType === 'RENEWAL' && activeSub && activeSub.ends_at) {
        startsAt = new Date(activeSub.ends_at);
      }

      let endsAt: Date;
      if (durationType.toLowerCase() === 'lifetime') {
        endsAt = new Date(startsAt.getTime() + 100 * 365 * 24 * 60 * 60 * 1000); // 100 years
      } else {
        const daysMap: Record<string, number> = { '1m': 30, '3m': 90, '6m': 180, '12m': 365 };
        const days = daysMap[durationType.toLowerCase()] || plan.duration_days || 30;
        endsAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000);
      }

      // Create internal user subscription
      const { data: newSub, error: subErr } = await supabase
        .from('user_subscriptions')
        .insert({
          user_id: userId,
          plan_id: planId,
          status: 'active',
          starts_at: startsAt.toISOString(),
          ends_at: endsAt.toISOString(),
          auto_renew: false,
          duration_type: durationType,
          price: 0.00,
          payment_status: 'paid',
          plan_duration_id: duration.id
        })
        .select()
        .single();

      if (subErr || !newSub) {
        throw new Error('Failed to create user subscription record: ' + subErr?.message);
      }

      // If upgrade, immediately expire previous subscription
      if (purchaseType === 'UPGRADE' && activeSub) {
        await supabase
          .from('user_subscriptions')
          .update({ status: 'expired', updated_at: new Date().toISOString() })
          .eq('id', activeSub.id);
      }

      // Insert transaction record as zero value bypass
      const { data: pRecord } = await supabase
        .from('payments')
        .insert({
          user_id: userId,
          subscription_id: newSub.id,
          gateway: 'bypass',
          gateway_order_id: `bypass_ord_${Date.now()}`,
          gateway_payment_id: `bypass_pay_${Date.now()}`,
          payment_method: 'bypass',
          amount: 0.00,
          currency: 'INR',
          status: 'paid',
          paid_at: now.toISOString()
        })
        .select()
        .single();

      // Redeem Coupon if applied
      if (couponCode && pRecord) {
        await CouponService.redeemCoupon(userId, couponCode, pRecord.id, discount);
      }

      // Generate invoice (idempotent by payment_id when payment exists)
      let existingBypassInv: any = null;
      if (pRecord?.id) {
        const { data: exInv } = await supabase
          .from('billing_invoices')
          .select('id')
          .eq('payment_id', pRecord.id)
          .maybeSingle();
        existingBypassInv = exInv;
      }

      if (!existingBypassInv) {
        const invoiceId = await this.generateUniqueInvoiceId(sysSettings.invoice_prefix || 'PRFX');
        const { error: bypassInvErr } = await supabase
          .from('billing_invoices')
          .insert({
            invoice_id: invoiceId,
            user_id: userId,
            subscription_id: newSub.id,
            payment_id: pRecord?.id || null,
            plan_name: plan.name,
            amount: basePrice,
            gst: 0.00,
            discount,
            final_amount: 0.00,
            status: 'paid',
            invoice_date: now.toISOString(),
            coupon_code: couponCode || null
          });

        if (bypassInvErr && !bypassInvErr.message?.includes('duplicate') && !bypassInvErr.message?.includes('unique')) {
          console.error('[createCheckout] Zero-amount invoice insert failed:', bypassInvErr.message);
        }
      }

      // Audit Logging
      await supabase.from('subscription_audit_logs').insert({
        user_id: userId,
        subscription_id: newSub.id,
        action: 'bypass_activation',
        details: `Zero-payment activation for plan: ${plan.name} (${durationType}). Applied coupon: ${couponCode || 'None'}. Proration offset: ₹${prorationCredit}.`,
        ip_address: ipAddress
      });

      return {
        success: true,
        zeroAmount: true,
        message: 'Subscription activated successfully via zero-payment promotion.'
      };
    }

    // 5. Normal Paid Flow with Razorpay Integration
    const razorpay = getRazorpayClient();

    // ── Auto-Renewal Hard Gate ──
    // If user explicitly requested auto-renewal but razorpay_plan_id is missing or
    // auto_renew_supported is false — BLOCK checkout with a structured error.
    // NEVER silently fall through to a one-time order.
    if (autoRenew) {
      if (!duration.auto_renew_supported) {
        return {
          success: false,
          code: 'AUTO_RENEWAL_UNAVAILABLE',
          message: 'Auto-renewal is not supported for this plan duration. Please select a monthly or annual plan to enable recurring billing.'
        };
      }
      if (!duration.razorpay_plan_id || duration.razorpay_plan_id.trim() === '') {
        return {
          success: false,
          code: 'AUTO_RENEWAL_UNAVAILABLE',
          message: 'Auto-renewal is currently unavailable for this plan. The recurring billing configuration is incomplete. Please contact support or disable auto-renewal to proceed.'
        };
      }
      // Validate Razorpay Plan ID format (must start with 'plan_')
      if (!duration.razorpay_plan_id.startsWith('plan_')) {
        return {
          success: false,
          code: 'AUTO_RENEWAL_UNAVAILABLE',
          message: 'Auto-renewal configuration is invalid for this plan. Please contact support.'
        };
      }
    }

    // Mode B: Auto-Renewing Subscriptions (Requires gateway plan ID)
    if (autoRenew && duration.auto_renew_supported && duration.razorpay_plan_id) {
      try {
        const rzpSub = await (razorpay.subscriptions.create({
          plan_id: duration.razorpay_plan_id,
          total_count: 120, // 10 years maximum
          quantity: 1
        }) as any);

        const startsAt = new Date();
        let endsAt: Date;
        if (durationType.toLowerCase() === 'lifetime') {
          endsAt = new Date(startsAt.getTime() + 100 * 365 * 24 * 60 * 60 * 1000);
        } else {
          const daysMap: Record<string, number> = { '1m': 30, '3m': 90, '6m': 180, '12m': 365 };
          const days = daysMap[durationType.toLowerCase()] || plan.duration_days || 30;
          endsAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000);
        }

        // Insert pending user subscription
        const { data: newSub, error: subError } = await supabase
          .from('user_subscriptions')
          .insert({
            user_id: userId,
            plan_id: planId,
            status: 'pending',
            starts_at: startsAt.toISOString(),
            ends_at: endsAt.toISOString(),
            auto_renew: true,
            duration_type: durationType,
            price: netPayable,
            payment_status: 'pending',
            plan_duration_id: duration.id
          })
          .select()
          .single();

        if (subError) {
          console.error('[SubscriptionService] Mode B failed to insert user subscription:', subError);
          return { success: false, message: 'Database error creating pending subscription: ' + subError.message, code: 'DATABASE_ERROR' };
        }

        // Insert Razorpay subscription record
        if (newSub) {
          const { error: rzpSubErr } = await supabase
            .from('razorpay_subscriptions')
            .insert({
              user_id: userId,
              subscription_id: newSub.id,
              razorpay_subscription_id: rzpSub.id,
              razorpay_plan_id: duration.razorpay_plan_id,
              auto_renew_enabled: true,
              auto_renew_status: rzpSub.status
            });

          if (rzpSubErr) {
            console.error('[SubscriptionService] Mode B failed to insert razorpay subscription record:', rzpSubErr);
            return { success: false, message: 'Database error linking gateway subscription: ' + rzpSubErr.message, code: 'DATABASE_ERROR' };
          }

          // Create pending payment entry
          const { data: pRecord, error: payError } = await supabase
            .from('payments')
            .insert({
              user_id: userId,
              subscription_id: newSub.id,
              gateway: 'razorpay',
              gateway_order_id: null,
              gateway_payment_id: null,
              amount: netPayable,
              currency: 'INR',
              status: 'pending',
              metadata: {
                razorpay_subscription_id: rzpSub.id,
                purchase_type: purchaseType,
                coupon_code: couponCode,
                coupon_id: couponId,
                discount,
                proration_credit: prorationCredit,
                gst_amount: roundedGst,
                base_amount: roundedBase
              }
            })
            .select()
            .single();

          return {
            success: true,
            zeroAmount: false,
            autoRenew: true,
            checkoutPayload: {
              subscription_id: rzpSub.id,
              payment_record_id: pRecord?.id,
              key_id: process.env.RAZORPAY_KEY_ID,
              amount: Math.round(netPayable * 100),
              plan_name: plan.name,
              purchase_type: purchaseType
            }
          };
        }
      } catch (err: any) {
        console.error('[SubscriptionService] Mode B Razorpay subscription creation failed:', {
          message: err.message,
          statusCode: err.statusCode,
          description: err.description,
          reason: err.reason,
          code: err.code
        });
        return { 
          success: false, 
          message: `Razorpay subscription creation failed: ${err.description || err.message}`,
          code: 'RAZORPAY_API_ERROR'
        };
      }
    }

    // Phase 8: Mock / Provider-Agnostic Order Flow
    const shouldUseMock = provider === 'mock' ||
      process.env.PAYMENT_SIMULATION_MODE === 'true' ||
      !process.env.RAZORPAY_KEY_ID;

    if (shouldUseMock) {
      try {
        const mockProvider = new MockPaymentProvider();
        const amountPaise = Math.round(netPayable * 100);

        const orderResult = await mockProvider.createOrder({
          userId,
          planId,
          planName: plan.name,
          durationType,
          amountPaise,
          currency: 'INR',
          receipt: `ord_${Date.now()}`,
          idempotencyKey
        });

        const startsAt = new Date();
        let endsAt: Date;
        if (durationType.toLowerCase() === 'lifetime') {
          endsAt = new Date(startsAt.getTime() + 100 * 365 * 24 * 60 * 60 * 1000);
        } else {
          const daysMap: Record<string, number> = { '1m': 30, '3m': 90, '6m': 180, '12m': 365 };
          const days = daysMap[durationType.toLowerCase()] || plan.duration_days || 30;
          endsAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000);
        }

        // Insert pending user subscription
        const { data: newSub, error: subError } = await supabase
          .from('user_subscriptions')
          .insert({
            user_id: userId,
            plan_id: planId,
            status: 'pending',
            starts_at: startsAt.toISOString(),
            ends_at: endsAt.toISOString(),
            auto_renew: false,
            duration_type: durationType,
            price: netPayable,
            payment_status: 'pending',
            plan_duration_id: duration.id
          })
          .select()
          .single();

        if (subError) {
          console.error('[SubscriptionService] Mock Order failed to insert user subscription:', subError);
          return { success: false, message: 'Database error creating pending subscription: ' + subError.message, code: 'DATABASE_ERROR' };
        }

        // Create pending payment entry
        const { data: pRecord, error: payError } = await supabase
          .from('payments')
          .insert({
            user_id: userId,
            subscription_id: newSub?.id,
            gateway: 'mock',
            gateway_order_id: orderResult.orderId,
            gateway_payment_id: null,
            amount: netPayable,
            currency: 'INR',
            status: 'created',
            metadata: {
              purchase_type: purchaseType,
              coupon_code: couponCode,
              coupon_id: couponId,
              discount,
              proration_credit: prorationCredit,
              gst_amount: roundedGst,
              base_amount: roundedBase,
              is_mock: true
            }
          })
          .select()
          .single();

        if (payError) {
          console.error('[SubscriptionService] Mock Order failed to insert payment record:', payError);
          return { success: false, message: 'Database error creating pending payment log: ' + payError.message, code: 'DATABASE_ERROR' };
        }

        // Log initial lifecycle transition CREATED -> PENDING
        if (pRecord?.id) {
          await PaymentLifecycleService.transition({
            paymentId: pRecord.id,
            fromStatus: 'CREATED',
            toStatus: 'PENDING',
            actorType: 'SYSTEM',
            actorId: userId,
            reason: 'Simulated checkout order created'
          });
        }

        const checkoutResponse = {
          success: true,
          zeroAmount: false,
          autoRenew: false,
          provider: 'mock',
          checkoutPayload: {
            order_id: orderResult.orderId,
            payment_record_id: pRecord?.id,
            key_id: 'mock_key_prefix4mock_2026',
            amount: amountPaise,
            currency: 'INR',
            plan_name: plan.name,
            purchase_type: purchaseType
          }
        };

        if (idempotencyKey) {
          await PaymentIdempotencyService.resolve(idempotencyKey, checkoutResponse, orderResult.orderId);
        }

        return checkoutResponse;
      } catch (err: any) {
        console.error('[SubscriptionService] Mock order creation failed:', err.message);
        if (idempotencyKey) {
          await PaymentIdempotencyService.fail(idempotencyKey, { success: false, code: err.code || 'MOCK_ORDER_FAILED', message: err.message });
        }
        return {
          success: false,
          code: err.code || 'MOCK_ORDER_FAILED',
          message: err.message || 'Failed to create mock order'
        };
      }
    }

    // Mode A: One-Time Payment Flow (Standard Razorpay Order)
    try {
      const rzpOrder = await razorpay.orders.create({
        amount: Math.round(netPayable * 100), // paise
        currency: 'INR',
        receipt: `ord_${Date.now()}`
      });

      const startsAt = new Date();
      let endsAt: Date;
      if (durationType.toLowerCase() === 'lifetime') {
        endsAt = new Date(startsAt.getTime() + 100 * 365 * 24 * 60 * 60 * 1000);
      } else {
        const daysMap: Record<string, number> = { '1m': 30, '3m': 90, '6m': 180, '12m': 365 };
        const days = daysMap[durationType.toLowerCase()] || plan.duration_days || 30;
        endsAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000);
      }

      // Insert pending user subscription
      const { data: newSub, error: subError } = await supabase
        .from('user_subscriptions')
        .insert({
          user_id: userId,
          plan_id: planId,
          status: 'pending',
          starts_at: startsAt.toISOString(),
          ends_at: endsAt.toISOString(),
          auto_renew: false,
          duration_type: durationType,
          price: netPayable,
          payment_status: 'pending',
          plan_duration_id: duration.id
        })
        .select()
        .single();

      if (subError) {
        console.error('[SubscriptionService] Mode A failed to insert user subscription:', subError);
        return { success: false, message: 'Database error creating pending subscription: ' + subError.message, code: 'DATABASE_ERROR' };
      }

      if (newSub) {
        // Create pending payment entry
        const { data: pRecord, error: payError } = await supabase
          .from('payments')
          .insert({
            user_id: userId,
            subscription_id: newSub.id,
            gateway: 'razorpay',
            gateway_order_id: rzpOrder.id,
            gateway_payment_id: null,
            amount: netPayable,
            currency: 'INR',
            status: 'created',
            metadata: {
              purchase_type: purchaseType,
              coupon_code: couponCode,
              coupon_id: couponId,
              discount,
              proration_credit: prorationCredit,
              gst_amount: roundedGst,
              base_amount: roundedBase
            }
          })
          .select()
          .single();

        if (payError) {
          console.error('[SubscriptionService] Mode A failed to insert payment record:', payError);
          return { success: false, message: 'Database error creating pending payment log: ' + payError.message, code: 'DATABASE_ERROR' };
        }

        return {
          success: true,
          zeroAmount: false,
          autoRenew: false,
          checkoutPayload: {
            order_id: rzpOrder.id,
            payment_record_id: pRecord?.id,
            key_id: process.env.RAZORPAY_KEY_ID,
            amount: Math.round(netPayable * 100),
            plan_name: plan.name,
            purchase_type: purchaseType
          }
        };
      }
    } catch (err: any) {
      console.error('[SubscriptionService] Mode A Razorpay creation failed:', {
        message: err.message,
        statusCode: err.statusCode,
        description: err.description,
        reason: err.reason,
        code: err.code
      });
      return { 
        success: false, 
        message: `Razorpay order creation failed: ${err.description || err.message}`,
        code: 'RAZORPAY_API_ERROR'
      };
    }

    return { success: false, message: 'An unknown order creation error occurred.' };
  }

  /**
   * Verify standard or recurring payment signature server-side.
   */
  static async verifyPayment(params: {
    userId: string;
    orderId?: string;
    paymentId: string;
    signature: string;
    razorpaySubscriptionId?: string;
    ipAddress?: string;
  }) {
    const supabase = getAdminClient();
    const { userId, orderId, paymentId, signature, razorpaySubscriptionId, ipAddress } = params;

    // 1. Cryptographic HMAC check
    let textToHash = '';
    if (razorpaySubscriptionId) {
      textToHash = `${paymentId}|${razorpaySubscriptionId}`;
    } else if (orderId) {
      textToHash = `${orderId}|${paymentId}`;
    } else {
      throw new Error('Either orderId or razorpaySubscriptionId is required for payment verification.');
    }

    const isMockOrder = Boolean(orderId?.startsWith('mock_'));
    const secret = isMockOrder
      ? MockPaymentProvider.getSimulatedSecret()
      : (process.env.RAZORPAY_KEY_SECRET || '').trim();

    if (!secret) {
      throw new WebhookSecurityError(
        'Gateway payment verification secret is not configured.',
        503,
        'GATEWAY_SECRET_UNCONFIGURED'
      );
    }

    if (!SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe(textToHash, signature, secret)) {
      throw new WebhookSecurityError('Cryptographic signature verification failed.', 401, 'INVALID_SIGNATURE');
    }

    // 2. Fetch pending payment
    let query = supabase.from('payments').select('*');
    if (razorpaySubscriptionId) {
      // Find based on metadata
      query = query.contains('metadata', { razorpay_subscription_id: razorpaySubscriptionId });
    } else {
      query = query.eq('gateway_order_id', orderId);
    }

    const { data: pRecord, error: pErr } = await query.maybeSingle();

    if (pErr || !pRecord) {
      throw new Error('Payment record not found in system history.');
    }

    if (pRecord.user_id !== userId) {
      throw new WebhookSecurityError('Forbidden. Access denied.', 403, 'PAYMENT_OWNERSHIP_MISMATCH');
    }

    // Idempotency: If already paid/captured, return immediately before recording duplicate transitions
    if (pRecord.status === 'paid' || pRecord.status === 'captured') {
      return { success: true, alreadyProcessed: true, message: 'Payment verified and subscription is already active.' };
    }

    // Phase 8: Authoritative State Transition to CAPTURED
    await PaymentLifecycleService.transition({
      paymentId: pRecord.id,
      fromStatus: (pRecord.status || 'pending').toUpperCase() as any,
      toStatus: 'CAPTURED',
      actorType: 'USER',
      actorId: userId,
      reason: isMockOrder ? 'Client mock payment verification' : 'Client gateway payment verification'
    });

    // Call shared activation helper
    const activationResult = await this.confirmPaymentAndActivate(supabase, pRecord, paymentId);

    return { success: true, alreadyProcessed: Boolean((activationResult as any)?.alreadyProcessed) };
  }

  /**
   * Helper to fetch a payment from Razorpay with retries on network/transient failures.
   */
  static async fetchRazorpayPaymentWithRetry(paymentId: string, retries = 3, delay = 1000): Promise<any> {
    const razorpay = getRazorpayClient();
    for (let i = 0; i < retries; i++) {
      try {
        const rzpPayment = await razorpay.payments.fetch(paymentId);
        if (rzpPayment && rzpPayment.method) {
          return rzpPayment;
        }
      } catch (err: any) {
        console.warn(`[fetchRazorpayPaymentWithRetry] Attempt ${i + 1} failed for payment ${paymentId}: ${err.message}`);
        if (i < retries - 1) {
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }
    return null;
  }

  /**
   * Reconcile past historical Razorpay payments where payment_method is NULL.
   */
  static async reconcileHistoricalPayments(): Promise<void> {
    const supabase = getAdminClient();
    const { data: payments, error } = await supabase
      .from('payments')
      .select('id, gateway_payment_id')
      .eq('gateway', 'razorpay')
      .is('payment_method', null)
      .eq('status', 'paid')
      .not('gateway_payment_id', 'is', null);

    if (error) {
      console.error('[reconcileHistoricalPayments] Query failed:', error.message);
      return;
    }

    if (payments && payments.length > 0) {
      console.log(`[reconcileHistoricalPayments] Reconciling ${payments.length} historical NULL payments...`);
      for (const p of payments) {
        try {
          const rzpPayment = await this.fetchRazorpayPaymentWithRetry(p.gateway_payment_id);
          const paymentMethod = rzpPayment?.method || 'unknown';
          await supabase
            .from('payments')
            .update({ payment_method: paymentMethod })
            .eq('id', p.id);
          console.log(`[reconcileHistoricalPayments] Successfully updated payment ${p.gateway_payment_id} -> ${paymentMethod}`);
        } catch (err: any) {
          console.warn(`[reconcileHistoricalPayments] Failed for payment ${p.gateway_payment_id}:`, err.message);
        }
      }
    }
  }

  /**
   * Shared business helper to transition payment to paid, activate user subscription,
   * link gateway records, redeem coupon, generate tax invoice, and record audit trail.
   */
  static async confirmPaymentAndActivate(supabase: any, pRecord: any, paymentId: string, passedPaymentMethod?: string) {
    const tStart = Date.now();
    const userId = pRecord.user_id;
    const now = new Date();

    // Fetch actual payment method from Razorpay if gateway is razorpay
    let paymentMethod: string | null = passedPaymentMethod || null;
    const rzpFetchStart = Date.now();
    if (!paymentMethod && pRecord.gateway === 'razorpay') {
      try {
        const rzpPayment = await this.fetchRazorpayPaymentWithRetry(paymentId);
        paymentMethod = rzpPayment?.method || null;
      } catch (rzpErr: any) {
        console.warn('[confirmPaymentAndActivate] Razorpay payment fetch failed:', rzpErr.message);
      }
    }
    const rzpFetchMs = Date.now() - rzpFetchStart;

    const finalPaymentMethod = paymentMethod || pRecord.payment_method || 'unknown';

    // 0. Pre-fetch subscription & validate state machine transition before marking payment active
    const fetchSubStart = Date.now();
    const { data: sub } = await supabase
      .from('user_subscriptions')
      .select('*, subscription_plans(*)')
      .eq('id', pRecord.subscription_id)
      .single();

    if (!sub) {
      throw new Error('Associated user subscription record is missing.');
    }

    const transitionCheck = SubscriptionLifecycleStateMachine.validateTransition({
      currentStatus: sub.status,
      targetStatus: 'active',
      trigger: 'payment_verified',
      now,
      endsAt: sub.ends_at,
    });

    if (!transitionCheck.allowed) {
      await supabase.from('subscription_audit_logs').insert({
        user_id: userId,
        subscription_id: sub.id,
        action: 'activation_rejected_terminal_state',
        details: `Rejected activation for payment ${paymentId}: ${transitionCheck.reason}`,
      });
      throw new SubscriptionLifecycleError(transitionCheck.reason, 409, transitionCheck.code);
    }
    const fetchSubMs = Date.now() - fetchSubStart;

    // 1. Update payment record to paid (optimistic locking prevents concurrent double activations)
    const updatePaymentStart = Date.now();
    const { data: updatedPayments, error: pUpdErr } = await supabase
      .from('payments')
      .update({
        status: 'paid',
        gateway_payment_id: paymentId,
        payment_method: finalPaymentMethod,
        paid_at: now.toISOString()
      })
      .eq('id', pRecord.id)
      .neq('status', 'paid')
      .select();

    if (pUpdErr) throw pUpdErr;

    if (!updatedPayments || updatedPayments.length === 0) {
      console.log(`[confirmPaymentAndActivate] Payment ${pRecord.id} was already updated by another execution. Aborting duplicate activation.`);
      return { success: true, alreadyProcessed: true };
    }
    const updatePaymentMs = Date.now() - updatePaymentStart;

    // 3. Activate Entitlements & Expiries
    const activateSubStart = Date.now();
    let startsAt = now;

    // Check if this was a renewal of an active subscription
    const metadata = pRecord.metadata || {};
    const purchaseType = metadata.purchase_type || 'NEW';

    if (purchaseType === 'RENEWAL') {
      const { data: currentActive } = await supabase
        .from('user_subscriptions')
        .select('ends_at')
        .eq('user_id', userId)
        .eq('plan_id', sub.plan_id)
        .eq('status', 'active')
        .maybeSingle();

      if (currentActive && currentActive.ends_at) {
        startsAt = new Date(currentActive.ends_at);
      }
    }

    let endsAt: Date;
    if (sub.duration_type.toLowerCase() === 'lifetime') {
      endsAt = new Date(startsAt.getTime() + 100 * 365 * 24 * 60 * 60 * 1000); // 100 years
    } else {
      const days = sub.subscription_plans?.duration_days || 30;
      endsAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000);
    }

    // Update Subscription Status to active (clearing any grace period or failure locks)
    const wasInGraceOrFailed = sub.status === 'grace_period' || sub.payment_status === 'failed';
    const { error: subUpdErr } = await supabase
      .from('user_subscriptions')
      .update({
        status: 'active',
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        payment_status: 'paid',
        grace_period_end: null,
        updated_at: now.toISOString()
      })
      .eq('id', sub.id);

    if (subUpdErr) {
      await supabase.from('payment_reconciliation_findings').insert({
        discrepancy_type: 'STATUS_INCONSISTENCY',
        order_id: pRecord.gateway_order_id || null,
        payment_id: pRecord.id,
        expected_state: 'active',
        actual_state: String(sub.status),
        details: {
          reason: 'payment_paid_subscription_activation_failed',
          subscriptionId: sub.id,
        },
      });
      throw new Error('Failed to activate user subscription after payment confirmation.');
    }

    if (wasInGraceOrFailed) {
      await supabase.from('subscription_audit_logs').insert({
        user_id: userId,
        subscription_id: sub.id,
        action: 'subscription_recovered',
        details: `Subscription successfully recovered from payment failure/grace period via payment ${paymentId}. Entitlements restored.`
      });
    }

    // If Mode B recurring subscription, update the Razorpay subscriptions table mapping
    const rzpSubId = metadata.razorpay_subscription_id;
    if (rzpSubId) {
      await supabase
        .from('razorpay_subscriptions')
        .update({
          auto_renew_status: 'active',
          current_billing_period_start: startsAt.toISOString(),
          current_billing_period_end: endsAt.toISOString(),
          next_charge_at: endsAt.toISOString(),
          last_renewal_payment_id: paymentId,
          last_renewal_at: now.toISOString(),
          updated_at: now.toISOString()
         })
        .eq('razorpay_subscription_id', rzpSubId);
    }

    // If upgrade, immediately expire previous subscription
    if (purchaseType === 'UPGRADE') {
      await supabase
        .from('user_subscriptions')
        .update({ status: 'expired', updated_at: now.toISOString() })
        .eq('user_id', userId)
        .eq('status', 'active')
        .neq('id', sub.id);
    }
    const activateSubMs = Date.now() - activateSubStart;

    // 4. Redeem applied coupon
    const couponStart = Date.now();
    if (metadata.coupon_code) {
      await CouponService.redeemCoupon(userId, metadata.coupon_code, pRecord.id, Number(metadata.discount || 0.00));
    }
    const couponMs = Date.now() - couponStart;

    // 5. Generate Billing Invoice (idempotent — skip if already exists for this payment)
    const invoiceStart = Date.now();
    const { data: existingInvoice } = await supabase
      .from('billing_invoices')
      .select('id, invoice_id')
      .eq('payment_id', pRecord.id)
      .maybeSingle();

    if (!existingInvoice) {
      const settings = await this.getSettings();
      const invoiceId = await this.generateUniqueInvoiceId(settings.invoice_prefix || 'PRFX');

      const grossRecorded =
        metadata.base_amount !== undefined && metadata.base_amount !== null
          ? Number(metadata.base_amount) + Number(metadata.gst_amount || 0)
          : Number(pRecord.amount) + Number(metadata.discount || 0);

      const { error: invErr } = await supabase
        .from('billing_invoices')
        .insert({
          invoice_id: invoiceId,
          user_id: userId,
          subscription_id: sub.id,
          payment_id: pRecord.id,
          plan_name: sub.subscription_plans?.name || 'Subscription Package',
          amount: Number.isFinite(grossRecorded) ? Number(grossRecorded.toFixed(2)) : Number(pRecord.amount),
          gst: Number(metadata.gst_amount || 0.00),
          discount: Number(metadata.discount || 0.00),
          final_amount: Number(pRecord.amount),
          status: 'paid',
          invoice_date: now.toISOString(),
          coupon_code: metadata.coupon_code || null
        });

      if (invErr && !invErr.message?.includes('duplicate') && !invErr.message?.includes('unique')) {
        console.error('[confirmPaymentAndActivate] Invoice insert failed:', invErr.message);
      }
    }
    const invoiceMs = Date.now() - invoiceStart;

    // 5b. Partner Revenue Attribution & Commission Evaluation (Phase 14 - Completely non-blocking safe execution)
    try {
      const grossPaise = MathGuard.toPaise(Number(pRecord.amount));
      const discountPaise = metadata.discount ? MathGuard.toPaise(Number(metadata.discount)) : 0n;
      const couponCode = metadata.coupon_code || null;
      const purchaseType = (metadata.purchase_type as 'new' | 'renewal' | 'upgrade') || (pRecord.renewal_number && pRecord.renewal_number > 0 ? 'renewal' : 'new');

      await PaymentAttributionService.processPaymentAttribution({
        paymentId: pRecord.id,
        userId: userId,
        subscriptionId: sub.id,
        grossAmountPaise: grossPaise,
        discountPaise: discountPaise,
        couponCode: couponCode,
        purchaseType: purchaseType,
        paymentMetadata: metadata
      });
    } catch (attrErr: any) {
      console.error('[confirmPaymentAndActivate] Partner payment attribution error (non-blocking):', attrErr?.message || attrErr);
    }

    // 6. Audit logging (Asynchronous background path)
    supabase.from('subscription_audit_logs').insert({
      user_id: userId,
      subscription_id: sub.id,
      action: 'payment_verified',
      details: `Successful payment confirmation & subscription activation. Plan: ${sub.subscription_plans?.name} (${sub.duration_type}). Transaction ID: ${paymentId}.`
    }).catch((auditErr: any) => {
      console.error('[confirmPaymentAndActivate] Asynchronous audit logging failed:', auditErr.message);
    });

    // 7. Dispatch purchase success email (Asynchronous background path - completely non-blocking)
    (async () => {
      try {
        const { data: userData } = await supabase
          .from('users')
          .select('email, phone, user_roles(roles(code))')
          .eq('id', userId)
          .maybeSingle();

        const { data: profileData } = await supabase
          .from('user_profiles')
          .select('first_name, last_name')
          .eq('user_id', userId)
          .maybeSingle();

        const { data: invData } = await supabase
          .from('billing_invoices')
          .select('invoice_id')
          .eq('payment_id', pRecord.id)
          .maybeSingle();

        const settings = await this.getSettings();

        const userEmail = userData?.email || '';
        const joinedRole = Array.isArray(userData?.user_roles) ? userData.user_roles[0]?.roles : userData?.user_roles?.roles;
        const userRole = (joinedRole as any)?.code || 'student';
        const userName = profileData ? `${profileData.first_name || ''} ${profileData.last_name || ''}`.trim() : 'Valued Student';
        const invoiceNumber = invData?.invoice_id || '—';

        const formatPaymentMethod = (method: string | null) => {
          if (!method) return 'Not available';
          const m = method.toLowerCase().trim();
          if (m === 'upi') return 'UPI';
          if (m === 'card') return 'Card';
          if (m === 'netbanking') return 'Net Banking';
          if (m === 'wallet') return 'Wallet';
          if (m === 'emi') return 'EMI';
          if (m === 'bypass') return 'Promo Bypass';
          return method.charAt(0).toUpperCase() + method.slice(1);
        };

        const displayMethod = formatPaymentMethod(paymentMethod || pRecord.payment_method);

        const { EmailService } = require('./email.service');
        await EmailService.sendSubscriptionSuccessEmail(userId, userEmail, userName, {
          role: userRole === 'student' ? 'Student' : (userRole === 'aspirant' ? 'Aspirant' : 'Expert'),
          planName: sub.subscription_plans?.name || 'Subscription Package',
          duration: sub.duration_type === 'lifetime' ? 'Lifetime' : `${(sub.duration_type || '').replace('m', '')} Month(s)`,
          startDate: new Date(sub.starts_at || now).toISOString().split('T')[0],
          endDate: new Date(sub.ends_at || now).toISOString().split('T')[0],
          amountPaid: String(pRecord.amount),
          paymentMethod: displayMethod,
          paymentId: paymentId,
          invoiceNumber: invoiceNumber,
          autoRenew: !!sub.auto_renew,
          couponCode: metadata.coupon_code || null,
          supportEmail: settings.support_email || 'support@prefix.com'
        });
      } catch (emailErr: any) {
        console.error('[confirmPaymentAndActivate] Failed asynchronously to send purchase success email:', emailErr.message);
      }
    })();

    const totalDurationMs = Date.now() - tStart;
    console.info('[confirmPaymentAndActivate] timing breakdown:', {
      rzpFetchMs,
      updatePaymentMs,
      fetchSubMs,
      activateSubMs,
      couponMs,
      invoiceMs,
      totalDurationMs
    });

    return { success: true };
  }

  /**
   * Helper to generate unique serial invoice IDs based on configuration prefix.
   */
  private static async generateUniqueInvoiceId(prefix: string): Promise<string> {
    const supabase = getAdminClient();
    const safePrefix = String(prefix || 'PRFX').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'PRFX';
    const year = new Date().getFullYear();

    // Fetch overall count and latest matching invoice serial to avoid collisions after deletions
    const { count } = await supabase
      .from('billing_invoices')
      .select('id', { count: 'exact', head: true });

    const { data: latest } = await supabase
      .from('billing_invoices')
      .select('invoice_id')
      .ilike('invoice_id', `${safePrefix}-${year}-%`)
      .order('created_at', { ascending: false })
      .limit(1);

    let maxSerial = count || 0;
    const latestCode = latest?.[0]?.invoice_id;
    if (typeof latestCode === 'string') {
      const m = latestCode.match(new RegExp(`^${safePrefix}-${year}-(\\d+)`, 'i'));
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (Number.isFinite(parsed) && parsed > maxSerial) {
          maxSerial = parsed;
        }
      }
    }

    const serialNum = maxSerial + 1;
    const serialStr = String(serialNum).padStart(6, '0');
    const candidateId = `${safePrefix}-${year}-${serialStr}`;

    // Collision safety: check if this ID is already taken (concurrent writes)
    const { data: existing } = await supabase
      .from('billing_invoices')
      .select('id')
      .eq('invoice_id', candidateId)
      .maybeSingle();

    if (existing) {
      const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
      return `${safePrefix}-${year}-${serialStr}-${suffix}`;
    }

    return candidateId;
  }

  /**
   * Cancel automatic renewal / recurring cycle.
   * Authoritatively cancels mandate with Razorpay, verifies cancellation status,
   * distinguishes one-time purchases vs recurring, preserves paid-through access until ends_at,
   * and prevents orphaned state errors.
   */
  static async cancelAutoRenew(userId: string, subscriptionId: string) {
    const supabase = getAdminClient();

    // 1. Fetch user subscription details
    const { data: userSub } = await supabase
      .from('user_subscriptions')
      .select('id, auto_renew, status, starts_at, ends_at, plan_id')
      .eq('id', subscriptionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!userSub) {
      throw new Error('SUBSCRIPTION_NOT_FOUND: The specified subscription was not found.');
    }

    // Format paid-through date
    const formattedDate = userSub.ends_at
      ? new Date(userSub.ends_at).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : 'the end of your current billing period';

    // 2. Fetch Razorpay subscription mapping
    const { data: rzpSub } = await supabase
      .from('razorpay_subscriptions')
      .select('*')
      .eq('subscription_id', subscriptionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!rzpSub) {
      // ── Orphaned Subscription Protection ──
      // If auto_renew was true but no Razorpay mapping exists, this is a data integrity issue.
      if (userSub?.auto_renew === true) {
        await supabase.from('subscription_audit_logs').insert({
          user_id: userId,
          subscription_id: subscriptionId,
          action: 'orphaned_razorpay_subscription_error',
          details: `CRITICAL: Attempted to cancel auto-renewal for subscription ${subscriptionId} but no razorpay_subscriptions mapping record exists. Razorpay may still have an active recurring subscription for this user. Manual intervention required.`
        });
        throw new Error(
          'RAZORPAY_SUBSCRIPTION_MAPPING_MISSING: Auto-renewal cancellation cannot be confirmed. ' +
          'No Razorpay subscription mapping was found. Your Razorpay subscription may still be active and billing you. ' +
          'Please contact support immediately.'
        );
      }

      // Safe one-time purchase handling: ensure auto_renew is false
      await supabase
        .from('user_subscriptions')
        .update({ auto_renew: false, updated_at: new Date().toISOString() })
        .eq('id', subscriptionId)
        .eq('user_id', userId);

      return {
        success: true,
        isRecurring: false,
        autoRenewDisabled: true,
        gatewayConfirmed: true,
        paidThroughDate: userSub.ends_at,
        message: `This is a fixed-duration plan without recurring billing mandates. Your access remains active until ${formattedDate}.`,
      };
    }

    // Call Razorpay API to cancel at cycle end
    const razorpay = getRazorpayClient();
    try {
      // 1. Request cancellation at cycle end on Razorpay
      let rzpResult: any = null;
      try {
        rzpResult = await razorpay.subscriptions.cancel(rzpSub.razorpay_subscription_id, true);
      } catch (cancelErr: any) {
        console.warn(`[cancelAutoRenew] Razorpay cancel notice:`, cancelErr.message);
      }

      // 2. Authoritatively fetch and verify mandate cancellation from Razorpay
      let gatewayConfirmed = false;
      try {
        const fetchedSub: any = await razorpay.subscriptions.fetch(rzpSub.razorpay_subscription_id);
        if (
          fetchedSub &&
          (fetchedSub.status === 'cancelled' ||
            fetchedSub.status === 'completed' ||
            fetchedSub.cancel_at_cycle_end_at ||
            fetchedSub.ended_at)
        ) {
          gatewayConfirmed = true;
        }
      } catch (fetchErr: any) {
        console.warn(`[cancelAutoRenew] Razorpay fetch verification notice:`, fetchErr.message);
        if (rzpResult) {
          gatewayConfirmed = true;
        }
      }

      // Update local mappings
      await supabase
        .from('razorpay_subscriptions')
        .update({
          cancel_at_period_end: true,
          auto_renew_enabled: false,
          auto_renew_status: 'cancelled',
          updated_at: new Date().toISOString()
        })
        .eq('id', rzpSub.id);

      await supabase
        .from('user_subscriptions')
        .update({
          auto_renew: false,
          status: 'cancel_at_period_end',
          updated_at: new Date().toISOString()
        })
        .eq('id', subscriptionId);

      // Audit Log
      await supabase.from('subscription_audit_logs').insert({
        user_id: userId,
        subscription_id: subscriptionId,
        action: 'auto_renew_cancelled',
        details: `Cancelled auto-renewal for Razorpay Subscription: ${rzpSub.razorpay_subscription_id} at period end. Gateway confirmed: ${gatewayConfirmed}. Paid through: ${userSub.ends_at}.`
      });

      return {
        success: true,
        isRecurring: true,
        autoRenewDisabled: true,
        gatewayConfirmed,
        paidThroughDate: userSub.ends_at,
        razorpaySubscriptionId: rzpSub.razorpay_subscription_id,
        message: `Auto-renewal successfully cancelled. Your access remains fully active until ${formattedDate}.`,
      };
    } catch (err: any) {
      throw new Error('Failed to cancel recurring Razorpay subscription: ' + err.message);
    }
  }

  /**
   * User-initiated refund request.
   * Verifies payment ownership, payment status ('paid'), and refundable balance.
   */
  static async requestRefund(userId: string, paymentId: string, reason: string) {
    const supabase = getAdminClient();

    if (!reason || reason.trim().length < 5) {
      throw new Error('Please provide a meaningful reason for your refund request (minimum 5 characters).');
    }

    // 1. Fetch payment and verify ownership
    const { data: payment, error: pError } = await supabase
      .from('payments')
      .select('id, user_id, amount, currency, status, gateway, gateway_payment_id, created_at, subscription_id')
      .eq('id', paymentId)
      .eq('user_id', userId)
      .maybeSingle();

    if (pError || !payment) {
      throw new Error('PAYMENT_NOT_FOUND: The payment record does not exist or does not belong to you.');
    }

    if (payment.status !== 'paid' && (payment.status as any) !== 'captured') {
      throw new Error(`REFUND_INELIGIBLE: Only successfully completed payments can be refunded. Current status: ${payment.status}`);
    }

    // 2. Fetch existing refund records for this payment
    const { data: existingRefunds, error: rError } = await supabase
      .from('payment_refunds')
      .select('id, amount, status')
      .eq('payment_id', paymentId);

    if (rError) throw rError;

    // Check if there is already an active refund request
    const pendingRequest = (existingRefunds || []).find((r) => r.status === 'requested' || r.status === 'pending');
    if (pendingRequest) {
      throw new Error('A refund request for this payment is already under review.');
    }

    // Calculate total already refunded
    const totalRefunded = (existingRefunds || [])
      .filter((r) => r.status === 'processed')
      .reduce((sum, r) => sum + Number(r.amount), 0);

    const maxRefundable = Number(payment.amount) - totalRefunded;
    if (maxRefundable <= 0) {
      throw new Error('This payment has already been completely refunded.');
    }

    // 3. Create refund request record in payment_refunds
    const idempotencyKey = `req_${paymentId}_${Date.now()}`;
    const rzpRefundId = `req_${crypto.randomUUID()}`;

    const { data: refundRecord, error: insertError } = await supabase
      .from('payment_refunds')
      .insert({
        payment_id: payment.id,
        razorpay_payment_id: payment.gateway_payment_id || 'manual_bypass',
        razorpay_refund_id: rzpRefundId,
        amount: maxRefundable,
        currency: payment.currency || 'INR',
        status: 'requested',
        idempotency_key: idempotencyKey,
        reason: reason.trim(),
        created_by: userId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (insertError) throw insertError;

    // 4. Structured audit log
    await supabase.from('subscription_audit_logs').insert({
      user_id: userId,
      subscription_id: payment.subscription_id,
      action: 'refund_requested',
      details: `User requested refund for Payment ${payment.id}. Amount: ₹${maxRefundable}. Reason: ${reason.trim()}`
    });

    return {
      success: true,
      refundId: refundRecord.id,
      amount: maxRefundable,
      status: 'requested',
      message: 'Refund request submitted successfully. Our billing team will review it within 3-5 business days.',
    };
  }

  /**
   * Process a refund (Admin action).
   * Supports full or partial refund with gateway integration (Razorpay).
   */
  static async processRefund(
    adminUserId: string,
    params: {
      paymentId?: string;
      invoiceId?: string;
      refundRequestId?: string;
      amount?: number;
      reason?: string;
    }
  ) {
    const supabase = getAdminClient();
    const { paymentId, invoiceId, refundRequestId, reason } = params;

    let targetPaymentId = paymentId;

    if (!targetPaymentId && invoiceId) {
      const trimmedInvoiceId = String(invoiceId).trim();
      const isInvUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmedInvoiceId);
      const invQuery = supabase
        .from('billing_invoices')
        .select('*, payments(*)');
      const { data: inv } = await (isInvUuid
        ? invQuery.eq('id', trimmedInvoiceId)
        : invQuery.eq('invoice_id', trimmedInvoiceId)
      ).maybeSingle();

      if (inv) {
        targetPaymentId = inv.payment_id || inv.payments?.id;
      }
    }

    if (!targetPaymentId && refundRequestId) {
      const { data: refReq } = await supabase
        .from('payment_refunds')
        .select('*')
        .eq('id', refundRequestId)
        .maybeSingle();

      if (refReq) {
        targetPaymentId = refReq.payment_id;
      }
    }

    if (!targetPaymentId) {
      throw new Error('Unable to resolve payment for refund processing. paymentId, invoiceId, or refundRequestId is required.');
    }

    // Fetch payment record
    const { data: payment, error: pError } = await supabase
      .from('payments')
      .select('*')
      .eq('id', targetPaymentId)
      .maybeSingle();

    if (pError || !payment) {
      throw new Error('PAYMENT_NOT_FOUND: Target payment record does not exist.');
    }

    // Fetch existing refunds using exact integer paise math via MathGuard
    const { data: existingRefunds } = await supabase
      .from('payment_refunds')
      .select('*')
      .eq('payment_id', targetPaymentId);

    const paymentPaise = MathGuard.toPaise(Number(payment.amount));
    const totalProcessedPaise = (existingRefunds || [])
      .filter((r) => r.status === 'processed')
      .reduce((sum, r) => sum + MathGuard.toPaise(Number(r.amount)), 0n);

    const inFlightPendingPaise = (existingRefunds || [])
      .filter((r) => r.status === 'pending' || r.status === 'processing')
      .reduce((sum, r) => sum + MathGuard.toPaise(Number(r.amount)), 0n);

    const maxRefundablePaise = paymentPaise - totalProcessedPaise - inFlightPendingPaise;
    if (maxRefundablePaise <= 0n) {
      throw new Error('This payment has already been fully refunded or has full in-flight refunds.');
    }

    let requestedRefundPaise = maxRefundablePaise;
    if (params.amount !== undefined) {
      if (typeof params.amount !== 'number' || !Number.isFinite(params.amount) || params.amount <= 0) {
        throw new Error('Refund amount must be a valid positive number.');
      }
      requestedRefundPaise = MathGuard.toPaise(params.amount);
      if (requestedRefundPaise <= 0n) {
        throw new Error('Refund amount must be positive.');
      }
      if (requestedRefundPaise > maxRefundablePaise) {
        throw new Error(
          `REFUND_EXCEEDS_BALANCE: Requested refund amount (₹${MathGuard.toINR(requestedRefundPaise).toFixed(2)}) exceeds remaining refundable balance (₹${MathGuard.toINR(maxRefundablePaise).toFixed(2)}).`
        );
      }
    }

    const refundAmount = MathGuard.toINR(requestedRefundPaise);

    // Call Razorpay API if gateway is razorpay and payment has gateway_payment_id
    let rzpRefundId: string | null = null;
    const isLiveGateway =
      payment.gateway === 'razorpay' &&
      payment.gateway_payment_id &&
      !payment.gateway_payment_id.startsWith('manual') &&
      !payment.gateway_payment_id.startsWith('pay_test_') &&
      !payment.gateway_payment_id.startsWith('test_');

    if (isLiveGateway) {
      try {
        const razorpay = getRazorpayClient();
        const amountPaise = Math.round(refundAmount * 100);
        const rzpResponse: any = await razorpay.payments.refund(payment.gateway_payment_id, {
          amount: amountPaise,
          notes: {
            reason: reason || 'Admin authorized refund',
            admin_user_id: adminUserId,
            payment_id: payment.id,
          },
        });
        rzpRefundId = rzpResponse?.id || null;
      } catch (rzpErr: any) {
        console.error('[processRefund] Razorpay refund API failed:', rzpErr.message);
        throw new Error('Razorpay Gateway Refund Error: ' + (rzpErr.error?.description || rzpErr.message));
      }
    }

    const finalRzpRefundId = rzpRefundId || `ref_${crypto.randomUUID()}`;
    const idempotencyKey = `proc_${payment.id}_${Date.now()}`;
    const now = new Date().toISOString();

    // If there was an existing refund request in 'requested' status for this payment, update it; otherwise insert
    const requestedRecord = (existingRefunds || []).find((r) => r.status === 'requested');
    let refundRecordId: string;

    if (requestedRecord) {
      const { data: updatedRef, error: uError } = await supabase
        .from('payment_refunds')
        .update({
          status: 'processed',
          razorpay_refund_id: finalRzpRefundId,
          amount: refundAmount,
          reason: reason || requestedRecord.reason || 'Admin processed refund',
          updated_at: now,
        })
        .eq('id', requestedRecord.id)
        .select()
        .single();

      if (uError) throw uError;
      refundRecordId = updatedRef.id;
    } else {
      const { data: newRef, error: iError } = await supabase
        .from('payment_refunds')
        .insert({
          payment_id: payment.id,
          razorpay_payment_id: payment.gateway_payment_id || 'manual_bypass',
          razorpay_refund_id: finalRzpRefundId,
          amount: refundAmount,
          currency: payment.currency || 'INR',
          status: 'processed',
          idempotency_key: idempotencyKey,
          reason: reason || 'Admin authorized refund',
          created_by: adminUserId,
          created_at: now,
          updated_at: now,
        })
        .select()
        .single();

      if (iError) throw iError;
      refundRecordId = newRef.id;
    }

    const isFullRefund = (totalProcessedPaise + requestedRefundPaise) >= paymentPaise;

    // Update payment status
    await supabase
      .from('payments')
      .update({
        status: isFullRefund ? 'refunded' : 'partially_refunded',
        updated_at: now,
      })
      .eq('id', payment.id);

    // Update invoices
    await supabase
      .from('billing_invoices')
      .update({
        status: isFullRefund ? 'refunded' : 'partially_refunded',
        updated_at: now,
      })
      .eq('payment_id', payment.id);

    // If full refund and subscription active, cancel user subscription
    if (isFullRefund && payment.subscription_id) {
      await supabase
        .from('user_subscriptions')
        .update({
          status: 'cancelled',
          cancelled_at: now,
          auto_renew: false,
          updated_at: now,
        })
        .eq('id', payment.subscription_id);

      // Also cancel razorpay recurring subscription if exists
      const { data: rzpSub } = await supabase
        .from('razorpay_subscriptions')
        .select('*')
        .eq('subscription_id', payment.subscription_id)
        .maybeSingle();

      if (rzpSub) {
        try {
          const razorpay = getRazorpayClient();
          await razorpay.subscriptions.cancel(rzpSub.razorpay_subscription_id, false);
        } catch (subCancelErr: any) {
          console.warn('[processRefund] Cancel recurring sub notice:', subCancelErr.message);
        }
        await supabase
          .from('razorpay_subscriptions')
          .update({
            auto_renew_status: 'cancelled',
            auto_renew_enabled: false,
            updated_at: now,
          })
          .eq('id', rzpSub.id);
      }
    }

    // Audit Log
    await supabase.from('subscription_audit_logs').insert({
      user_id: payment.user_id,
      admin_user_id: adminUserId,
      subscription_id: payment.subscription_id,
      action: isFullRefund ? 'admin_full_refund' : 'admin_partial_refund',
      details: `Processed ₹${refundAmount} refund for Payment ${payment.id} (Gateway Refund ID: ${finalRzpRefundId}). Reason: ${reason || 'None'}. Full refund: ${isFullRefund}.`
    });

    return {
      success: true,
      refundId: refundRecordId,
      amount: refundAmount,
      isFullRefund,
      razorpayRefundId: finalRzpRefundId,
      status: 'processed',
      message: `Refund of ₹${refundAmount} processed successfully.`,
    };
  }

  /**
   * Fetch user's refunds list.
   */
  static async getUserRefunds(userId: string) {
    const supabase = getAdminClient();
    const { data: refunds, error } = await supabase
      .from('payment_refunds')
      .select('id, payment_id, razorpay_payment_id, razorpay_refund_id, amount, currency, status, reason, created_at, updated_at, payments!inner(user_id, amount, currency, status, gateway_payment_id)')
      .eq('payments.user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      // Fallback query if joined relation syntax varies
      const { data: userPayments } = await supabase
        .from('payments')
        .select('id')
        .eq('user_id', userId);

      const paymentIds = (userPayments || []).map((p) => p.id);
      if (paymentIds.length === 0) return [];

      const { data: fallbackRefunds } = await supabase
        .from('payment_refunds')
        .select('*')
        .in('payment_id', paymentIds)
        .order('created_at', { ascending: false });

      return fallbackRefunds || [];
    }

    return refunds || [];
  }

  /**
   * Step 1: Verify webhook signature and persist event for idempotency.
   * Called synchronously — returns before reconciliation starts.
   * The webhook route returns 200 after this, then calls reconcileWebhookEventById async.
   */
  static async persistWebhookEvent(rawBody: string, signature: string, eventId: string): Promise<{ duplicated: boolean; eventId: string }> {
    const supabase = getAdminClient();
    const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();

    if (!webhookSecret) {
      throw new WebhookSecurityError(
        'Razorpay webhook secret is not configured.',
        503,
        'WEBHOOK_SECRET_UNCONFIGURED'
      );
    }

    if (!SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe(rawBody, signature, webhookSecret)) {
      throw new WebhookSecurityError('Invalid Razorpay webhook signature header.', 401, 'INVALID_WEBHOOK_SIGNATURE');
    }

    if (!eventId || !String(eventId).trim()) {
      throw new WebhookSecurityError('Webhook request missing unique event ID.', 400, 'MISSING_EVENT_ID');
    }

    const payload = JSON.parse(rawBody);
    const eventType = typeof payload?.event === 'string' ? payload.event.trim() : '';
    if (!eventType) {
      throw new WebhookSecurityError('Webhook payload missing event type.', 400, 'MISSING_EVENT_TYPE');
    }

    // Idempotency: check if already processed or received
    const { data: existingEvent } = await supabase
      .from('razorpay_webhook_events')
      .select('processed')
      .eq('event_id', eventId)
      .maybeSingle();

    if (existingEvent) {
      return { duplicated: true, eventId };
    }

    // Persist event (upsert is safe for concurrent deliveries)
    const { error: insErr } = await supabase
      .from('razorpay_webhook_events')
      .upsert({
        event_id: eventId,
        event_type: eventType,
        payload,
        signature_valid: true,
        processed: false
      }, { onConflict: 'event_id' });

    if (insErr) throw insErr;

    // Insert job queue entry (ignore conflict if already exists from a previous attempt)
    await supabase
      .from('webhook_processing_jobs')
      .upsert({ event_id: eventId, status: 'pending' }, { onConflict: 'event_id', ignoreDuplicates: true });

    return { duplicated: false, eventId };
  }

  /**
   * Step 2: Reconcile a persisted webhook event against the database.
   * Called asynchronously (via setImmediate in the webhook route) after the 200 is returned.
   * Public so that the webhook route and any future background worker can call it.
   */
  static async reconcileWebhookEventById(eventId: string): Promise<void> {
    // Trigger the background worker queue processing asynchronously (fire-and-forget)
    setImmediate(() => {
      this.processWebhookQueue().catch((err: any) => {
        console.error('[reconcileWebhookEventById] processWebhookQueue failed:', err.message);
      });
    });
  }

  /**
   * Worker queue processor that loops to claim and run pending/retrying webhook jobs.
   */
  static async processWebhookQueue(): Promise<void> {
    const supabase = getAdminClient();
    let claimed = true;

    while (claimed) {
      // Call plpgsql claim_next_webhook_job to fetch and lock next available job atomically
      const { data, error } = await supabase.rpc('claim_next_webhook_job');
      if (error) {
        console.error('[processWebhookQueue] claim_next_webhook_job RPC failed:', error.message);
        break;
      }

      if (data && data.length > 0) {
        const { r_job_id, r_event_id, r_attempt_count } = data[0];
        console.info(`[processWebhookQueue] Claimed job ${r_job_id} for event ${r_event_id} (attempt ${r_attempt_count})`);

        try {
          await this.processWebhookEventById(r_event_id, r_job_id, r_attempt_count);
        } catch (err: any) {
          console.error(`[processWebhookQueue] Error processing event ${r_event_id}:`, err.message);
        }
      } else {
        claimed = false; // No more pending or retrying jobs
      }
    }
  }

  /**
   * Internal job processor executing the specific webhook event logic with state reconciliation.
   */
  static async processWebhookEventById(eventId: string, jobId: string, attemptCount: number): Promise<void> {
    const supabase = getAdminClient();

    const { data: event } = await supabase
      .from('razorpay_webhook_events')
      .select('*')
      .eq('event_id', eventId)
      .single();

    if (!event) {
      throw new Error(`Webhook event record not found: ${eventId}`);
    }

    try {
      const payload = event.payload;
      const eventType = event.event_type as string;

      switch (eventType) {
        case 'order.paid': {
          const entity = payload.payload?.order?.entity || {};
          const rzpOrderId = entity.id as string;
          const payEntity = payload.payload?.payment?.entity;
          const { data: pRecord } = await supabase
            .from('payments')
            .select('*')
            .eq('gateway_order_id', rzpOrderId)
            .maybeSingle();

          if (pRecord && pRecord.status !== 'paid' && pRecord.status !== 'captured') {
            const amtCheck = SubscriptionLifecycleStateMachine.validateGatewayAmountAndCurrency({
              gatewayAmountPaise: payEntity?.amount ?? entity.amount,
              gatewayCurrency: payEntity?.currency ?? entity.currency,
              expectedAmountValue: pRecord.amount,
              expectedCurrency: pRecord.currency || 'INR',
            });

            if (!amtCheck.valid) {
              await supabase.from('payment_reconciliation_findings').insert({
                discrepancy_type: amtCheck.code || 'AMOUNT_MISMATCH',
                order_id: rzpOrderId,
                payment_id: pRecord.id,
                expected_state: `${amtCheck.expectedPaise?.toString() || '0'} INR`,
                actual_state: `${amtCheck.gatewayPaise?.toString() || 'invalid'} ${String(payEntity?.currency ?? entity.currency ?? '')}`,
                details: { eventId, eventType, reason: amtCheck.reason },
              });
              await supabase.from('subscription_audit_logs').insert({
                user_id: pRecord.user_id,
                subscription_id: pRecord.subscription_id,
                action: 'webhook_reconciliation_hold',
                details: `Held order.paid (${eventId}) due to gateway validation mismatch: ${amtCheck.reason}`,
              });
              break;
            }

            const rzpPaymentId = (payEntity?.id as string) || `pay_wh_${Date.now()}`;
            const method = payEntity?.method as string | undefined;
            try {
              await this.confirmPaymentAndActivate(supabase, pRecord, rzpPaymentId, method);
            } catch (actErr: any) {
              if (actErr instanceof SubscriptionLifecycleError) {
                await supabase.from('payment_reconciliation_findings').insert({
                  discrepancy_type: 'STATUS_INCONSISTENCY',
                  order_id: rzpOrderId,
                  payment_id: pRecord.id,
                  expected_state: 'active',
                  actual_state: actErr.code,
                  details: { eventId, eventType, reason: actErr.message },
                });
              } else {
                throw actErr;
              }
            }
          }
          break;
        }

        case 'payment.captured': {
          const entity = payload.payload?.payment?.entity || {};
          const rzpPaymentId = entity.id as string;
          const rzpOrderId = entity.order_id as string;
          const method = entity.method as string | undefined;
          if (rzpOrderId) {
            const { data: pRecord } = await supabase
              .from('payments')
              .select('*')
              .eq('gateway_order_id', rzpOrderId)
              .maybeSingle();

            if (pRecord && pRecord.status !== 'paid' && pRecord.status !== 'captured') {
              const amtCheck = SubscriptionLifecycleStateMachine.validateGatewayAmountAndCurrency({
                gatewayAmountPaise: entity.amount,
                gatewayCurrency: entity.currency,
                expectedAmountValue: pRecord.amount,
                expectedCurrency: pRecord.currency || 'INR',
              });

              if (!amtCheck.valid) {
                await supabase.from('payment_reconciliation_findings').insert({
                  discrepancy_type: amtCheck.code || 'AMOUNT_MISMATCH',
                  order_id: rzpOrderId,
                  payment_id: pRecord.id,
                  expected_state: `${amtCheck.expectedPaise?.toString() || '0'} INR`,
                  actual_state: `${amtCheck.gatewayPaise?.toString() || 'invalid'} ${String(entity.currency ?? '')}`,
                  details: { eventId, eventType, reason: amtCheck.reason },
                });
                await supabase.from('subscription_audit_logs').insert({
                  user_id: pRecord.user_id,
                  subscription_id: pRecord.subscription_id,
                  action: 'webhook_reconciliation_hold',
                  details: `Held payment.captured (${eventId}) due to gateway validation mismatch: ${amtCheck.reason}`,
                });
                break;
              }

              try {
                await this.confirmPaymentAndActivate(supabase, pRecord, rzpPaymentId, method);
              } catch (actErr: any) {
                if (actErr instanceof SubscriptionLifecycleError) {
                  await supabase.from('payment_reconciliation_findings').insert({
                    discrepancy_type: 'STATUS_INCONSISTENCY',
                    order_id: rzpOrderId,
                    payment_id: pRecord.id,
                    expected_state: 'active',
                    actual_state: actErr.code,
                    details: { eventId, eventType, reason: actErr.message },
                  });
                } else {
                  throw actErr;
                }
              }
            }
          }
          break;
        }

        case 'payment.authorized': {
          const entity = payload.payload?.payment?.entity || {};
          const rzpOrderId = entity.order_id as string;
          if (rzpOrderId) {
            const { data: pRecord } = await supabase
              .from('payments')
              .select('id, user_id, subscription_id, status')
              .eq('gateway_order_id', rzpOrderId)
              .maybeSingle();
            if (pRecord && pRecord.status !== 'paid' && pRecord.status !== 'captured') {
              await PaymentLifecycleService.transition({
                paymentId: pRecord.id,
                fromStatus: (pRecord.status || 'pending').toUpperCase() as any,
                toStatus: 'AUTHORIZED',
                actorType: 'PROVIDER_WEBHOOK',
                actorId: 'razorpay',
                reason: `payment.authorized pending capture reconciliation (${eventId})`,
                metadata: { eventId },
              });
              await supabase.from('subscription_audit_logs').insert({
                user_id: pRecord.user_id,
                subscription_id: pRecord.subscription_id,
                action: 'webhook_payment_authorized_pending_capture',
                details: `Payment authorized (${eventId}); awaiting capture confirmation.`,
              });
            }
          }
          break;
        }

        case 'payment.failed': {
          const entity = payload.payload.payment.entity;
          const rzpOrderId = entity.order_id as string;
          const rzpPaymentId = entity.id as string;
          const failureReason = entity.error_description || entity.error_reason || 'Payment declined by gateway';
          const errorCode = entity.error_code || null;
          const eventTimestamp = entity.created_at ? new Date(entity.created_at * 1000) : new Date();

          if (rzpOrderId) {
            const failureResult = await this.handlePaymentFailure({
              gatewayOrderId: rzpOrderId,
              gatewayPaymentId: rzpPaymentId,
              failureReason,
              errorCode,
              eventTimestamp,
            });

            if (failureResult.status !== 'ignored_already_paid') {
              const { data: pRecord } = await supabase
                .from('payments')
                .select('*')
                .eq('gateway_order_id', rzpOrderId)
                .maybeSingle();

              // Dispatch payment failure email (safe try-catch)
              if (pRecord) {
                try {
                  const { data: userData } = await supabase
                    .from('users')
                    .select('email')
                    .eq('id', pRecord.user_id)
                    .maybeSingle();

                  const { data: profileData } = await supabase
                    .from('user_profiles')
                    .select('first_name, last_name')
                    .eq('user_id', pRecord.user_id)
                    .maybeSingle();

                  const { data: subInfo } = await supabase
                    .from('user_subscriptions')
                    .select('duration_type, subscription_plans(name)')
                    .eq('id', pRecord.subscription_id)
                    .single();

                  const userEmail = userData?.email || '';
                  const userName = profileData ? `${profileData.first_name || ''} ${profileData.last_name || ''}`.trim() : 'Valued Student';
                  const settings = await this.getSettings();

                  const { EmailService } = require('./email.service');
                  await EmailService.sendSubscriptionFailureEmail(pRecord.user_id, userEmail, userName, {
                    planName: (subInfo as any)?.subscription_plans?.name || 'Subscription Plan',
                    duration: subInfo?.duration_type === 'lifetime' ? 'Lifetime' : `${(subInfo?.duration_type || '').replace('m', '')} Month(s)`,
                    amountAttempted: String(pRecord.amount),
                    failureStatus: entity.error_description || 'Payment declined by card gateway',
                    orderId: pRecord.gateway_order_id || rzpOrderId,
                    dateStr: new Date().toLocaleString('en-IN'),
                    supportEmail: settings.support_email || 'support@prefix.com'
                  });
                } catch (emailErr: any) {
                  console.error('[payment.failed webhook] Failed to send failure email:', emailErr.message);
                }
              }
            }
          }
          break;
        }

        case 'subscription.activated': {
          const entity = payload.payload.subscription.entity;
          const rzpSubId = entity.id as string;

          const { data: subMap } = await supabase
            .from('razorpay_subscriptions')
            .select('subscription_id, user_id')
            .eq('razorpay_subscription_id', rzpSubId)
            .maybeSingle();

          if (subMap) {
            const { data: existingSub } = await supabase
              .from('user_subscriptions')
              .select('id, status, ends_at')
              .eq('id', subMap.subscription_id)
              .maybeSingle();

            const check = existingSub
              ? SubscriptionLifecycleStateMachine.validateTransition({
                  currentStatus: existingSub.status,
                  targetStatus: 'active',
                  trigger: 'webhook_subscription_activated',
                  endsAt: existingSub.ends_at,
                })
              : { allowed: false, code: 'SUBSCRIPTION_NOT_FOUND', reason: 'Missing subscription record' };

            if (!check.allowed) {
              await supabase.from('subscription_audit_logs').insert({
                user_id: subMap.user_id,
                subscription_id: subMap.subscription_id,
                action: 'webhook_activation_ignored',
                details: `Ignored stale/invalid subscription.activated webhook (${rzpSubId}): ${check.reason}`,
              });
              break;
            }

            await supabase
              .from('razorpay_subscriptions')
              .update({ auto_renew_status: 'active', updated_at: new Date().toISOString() })
              .eq('razorpay_subscription_id', rzpSubId);

            await supabase
              .from('user_subscriptions')
              .update({ status: 'active', payment_status: 'paid', updated_at: new Date().toISOString() })
              .eq('id', subMap.subscription_id);

            await supabase.from('subscription_audit_logs').insert({
              user_id: subMap.user_id,
              subscription_id: subMap.subscription_id,
              action: 'webhook_activated',
              details: `Razorpay subscription activated: ${rzpSubId} via webhook.`
            });
          }
          break;
        }

        case 'subscription.charged': {
          const entity = payload.payload.subscription.entity;
          const rzpSubId = entity.id as string;
          const payEntity = payload.payload.payment.entity;
          const rzpPaymentId = payEntity.id as string;
          const method = payEntity.method as string;
          const rawAmountPaise = Number(payEntity.amount || 0);
          const currency = String(payEntity.currency || 'INR').toUpperCase();

          if (!Number.isSafeInteger(rawAmountPaise) || rawAmountPaise <= 0 || currency !== 'INR') {
            await supabase.from('payment_reconciliation_findings').insert({
              discrepancy_type: currency !== 'INR' ? 'CURRENCY_MISMATCH' : 'AMOUNT_MISMATCH',
              order_id: rzpSubId,
              payment_id: rzpPaymentId,
              expected_state: 'positive INR integer paise',
              actual_state: `${String(payEntity.amount)} ${currency}`,
              details: { eventId, eventType },
            });
            break;
          }
          const amount = Number((BigInt(rawAmountPaise) / 100n).toString()) + Number(BigInt(rawAmountPaise) % 100n) / 100;

          const { data: rzpSub } = await supabase
            .from('razorpay_subscriptions')
            .select('*, user_subscriptions(*)')
            .eq('razorpay_subscription_id', rzpSubId)
            .maybeSingle();

          if (rzpSub && rzpSub.user_subscriptions) {
            const sub = rzpSub.user_subscriptions;

            if (String(sub.user_id) !== String(rzpSub.user_id)) {
              await supabase.from('payment_reconciliation_findings').insert({
                discrepancy_type: 'STATUS_INCONSISTENCY',
                order_id: rzpSubId,
                payment_id: rzpPaymentId,
                expected_state: `user_id=${rzpSub.user_id}`,
                actual_state: `user_id=${sub.user_id}`,
                details: { eventId, reason: 'subscription_user_ownership_mismatch' },
              });
              break;
            }

            const renewalAllowed = SubscriptionLifecycleStateMachine.validateTransition({
              currentStatus: sub.status,
              targetStatus: 'active',
              trigger: 'webhook_subscription_charged',
              endsAt: sub.ends_at,
            });
            if (!renewalAllowed.allowed) {
              await supabase.from('subscription_audit_logs').insert({
                user_id: rzpSub.user_id,
                subscription_id: sub.id,
                action: 'webhook_renewal_rejected_terminal_state',
                details: `Renewal charge ${rzpPaymentId} rejected for terminal subscription (${sub.status}). Requires reconciliation.`,
              });
              await supabase.from('payment_reconciliation_findings').insert({
                discrepancy_type: 'STATUS_INCONSISTENCY',
                order_id: rzpSubId,
                payment_id: rzpPaymentId,
                expected_state: 'renewable subscription',
                actual_state: String(sub.status),
                details: { eventId, subscriptionId: sub.id, amountPaise: rawAmountPaise },
              });
              break;
            }

            const now = new Date();
            const startsAt = new Date(sub.ends_at || now.toISOString());

            const { data: plan } = await supabase
              .from('subscription_plans')
              .select('duration_days, name')
              .eq('id', sub.plan_id)
              .single();

            let endsAt: Date | null = null;
            if (sub.duration_type !== 'lifetime') {
              const days = plan?.duration_days || 30;
              endsAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000);
            }

            // Idempotency: check if this payment was already recorded
            const { data: existingPayment } = await supabase
              .from('payments')
              .select('id')
              .eq('gateway_payment_id', rzpPaymentId)
              .maybeSingle();

            if (!existingPayment) {
              await supabase
                .from('user_subscriptions')
                .update({
                  status: 'active',
                  starts_at: startsAt.toISOString(),
                  ends_at: endsAt ? endsAt.toISOString() : null,
                  payment_status: 'paid',
                  updated_at: now.toISOString()
                })
                .eq('id', sub.id);

              await supabase
                .from('razorpay_subscriptions')
                .update({
                  current_billing_period_start: startsAt.toISOString(),
                  current_billing_period_end: endsAt ? endsAt.toISOString() : null,
                  next_charge_at: endsAt ? endsAt.toISOString() : null,
                  renewal_attempt_count: 0,
                  last_renewal_payment_id: rzpPaymentId,
                  last_renewal_at: now.toISOString(),
                  updated_at: now.toISOString()
                })
                .eq('id', rzpSub.id);

              // Fetch actual payment method from Razorpay for this renewal payment if payload method missing
              let paymentMethod: string | null = method || null;
              if (!paymentMethod) {
                try {
                  const rzpPayment = await this.fetchRazorpayPaymentWithRetry(rzpPaymentId);
                  paymentMethod = rzpPayment?.method || null;
                } catch (rzpErr: any) {
                  console.warn('[subscription.charged webhook] Razorpay payment fetch failed:', rzpErr.message);
                }
              }

              const finalMethod = paymentMethod || 'unknown';

              const { data: pRecord } = await supabase
                .from('payments')
                .insert({
                  user_id: rzpSub.user_id,
                  subscription_id: sub.id,
                  gateway: 'razorpay',
                  gateway_order_id: null,
                  gateway_payment_id: rzpPaymentId,
                  payment_method: finalMethod,
                  amount,
                  currency: 'INR',
                  status: 'paid',
                  paid_at: now.toISOString(),
                  razorpay_subscription_id: rzpSubId,
                  billing_cycle: Number(rzpSub.renewal_attempt_count) + 1
                })
                .select()
                .single();

              if (pRecord) {
                const { data: existingRenewInv } = await supabase
                  .from('billing_invoices')
                  .select('id, invoice_id')
                  .eq('payment_id', pRecord.id)
                  .maybeSingle();

                let invoiceId = existingRenewInv?.invoice_id;
                const settings = await this.getSettings();
                if (!existingRenewInv) {
                  invoiceId = await this.generateUniqueInvoiceId(settings.invoice_prefix || 'PRFX');
                  const gstPercent = Number(settings.gst || 18);
                  const base = amount / (1 + (gstPercent / 100));
                  const gst = amount - base;

                  await supabase.from('billing_invoices').insert({
                    invoice_id: invoiceId,
                    user_id: rzpSub.user_id,
                    subscription_id: sub.id,
                    payment_id: pRecord.id,
                    plan_name: plan?.name || 'Extended Subscription Package',
                    amount,
                    gst: Number(gst.toFixed(2)),
                    discount: 0.00,
                    final_amount: amount,
                    status: 'paid',
                    invoice_date: now.toISOString()
                  });
                }

                // Send success email for auto-renewal
                try {
                  const { data: userData } = await supabase
                    .from('users')
                    .select('email, phone, user_roles(roles(code))')
                    .eq('id', rzpSub.user_id)
                    .maybeSingle();

                  const { data: profileData } = await supabase
                    .from('user_profiles')
                    .select('first_name, last_name')
                    .eq('user_id', rzpSub.user_id)
                    .maybeSingle();

                  const userEmail = userData?.email || '';
                  const joinedRole = Array.isArray(userData?.user_roles) ? (userData?.user_roles as any[])[0]?.roles : (userData?.user_roles as any)?.roles;
                  const userRole = (joinedRole as any)?.code || 'student';
                  const userName = profileData ? `${profileData.first_name || ''} ${profileData.last_name || ''}`.trim() : 'Valued Student';

                  const formatPaymentMethod = (methodStr: string | null) => {
                    if (!methodStr) return 'Not available';
                    const m = methodStr.toLowerCase().trim();
                    if (m === 'upi') return 'UPI';
                    if (m === 'card') return 'Card';
                    if (m === 'netbanking') return 'Net Banking';
                    if (m === 'wallet') return 'Wallet';
                    if (m === 'emi') return 'EMI';
                    if (m === 'bypass') return 'Promo Bypass';
                    return methodStr.charAt(0).toUpperCase() + methodStr.slice(1);
                  };

                  const displayMethod = formatPaymentMethod(finalMethod);

                  const { EmailService } = require('./email.service');
                  await EmailService.sendSubscriptionSuccessEmail(rzpSub.user_id, userEmail, userName, {
                    role: userRole === 'student' ? 'Student' : (userRole === 'aspirant' ? 'Aspirant' : 'Expert'),
                    planName: plan?.name || 'Subscription Package',
                    duration: sub.duration_type === 'lifetime' ? 'Lifetime' : `${(sub.duration_type || '').replace('m', '')} Month(s)`,
                    startDate: startsAt.toISOString().split('T')[0],
                    endDate: endsAt ? endsAt.toISOString().split('T')[0] : '—',
                    amountPaid: String(amount),
                    paymentMethod: displayMethod,
                    paymentId: rzpPaymentId,
                    invoiceNumber: invoiceId,
                    autoRenew: true,
                    couponCode: null,
                    supportEmail: settings.support_email || 'support@prefix.com'
                  });
                } catch (emailErr: any) {
                  console.error('[subscription.charged webhook] Failed to send renewal success email:', emailErr.message);
                }
              }

              await supabase.from('subscription_audit_logs').insert({
                user_id: rzpSub.user_id,
                subscription_id: sub.id,
                action: 'webhook_renewal_charged',
                details: `Auto-renewal charge success: payment ${rzpPaymentId} for ${rzpSubId}. Amount: ₹${amount}.`
              });
            }
          }
          break;
        }

        case 'subscription.pending': {
          const entity = payload.payload.subscription.entity;
          const rzpSubId = entity.id as string;

          const { data: rzpSub } = await supabase
            .from('razorpay_subscriptions')
            .select('subscription_id, user_id')
            .eq('razorpay_subscription_id', rzpSubId)
            .maybeSingle();

          if (rzpSub) {
            await this.handlePaymentFailure({
              subscriptionId: rzpSub.subscription_id,
              userId: rzpSub.user_id,
              failureReason: 'Recurring subscription charge failed / pending renewal',
              eventTimestamp: entity.charge_at ? new Date(entity.charge_at * 1000) : new Date(),
            });

            await supabase
              .from('razorpay_subscriptions')
              .update({ auto_renew_status: 'pending', updated_at: new Date().toISOString() })
              .eq('razorpay_subscription_id', rzpSubId);
          }
          break;
        }

        case 'subscription.halted': {
          const entity = payload.payload.subscription.entity;
          const rzpSubId = entity.id as string;

          const { data: rzpSub } = await supabase
            .from('razorpay_subscriptions')
            .select('subscription_id, user_id')
            .eq('razorpay_subscription_id', rzpSubId)
            .maybeSingle();

          if (rzpSub) {
            await supabase
              .from('user_subscriptions')
              .update({ status: 'expired', updated_at: new Date().toISOString() })
              .eq('id', rzpSub.subscription_id);

            await supabase
              .from('razorpay_subscriptions')
              .update({ auto_renew_status: 'halted', updated_at: new Date().toISOString() })
              .eq('razorpay_subscription_id', rzpSubId);

            await supabase.from('subscription_audit_logs').insert({
              user_id: rzpSub.user_id,
              subscription_id: rzpSub.subscription_id,
              action: 'webhook_halted',
              details: 'Subscription halted; retries exhausted. Revoking entitlements.'
            });
          }
          break;
        }

        case 'subscription.cancelled': {
          const entity = payload.payload.subscription.entity;
          const rzpSubId = entity.id as string;

          const { data: rzpSub } = await supabase
            .from('razorpay_subscriptions')
            .select('subscription_id, user_id')
            .eq('razorpay_subscription_id', rzpSubId)
            .maybeSingle();

          if (rzpSub) {
            await supabase
              .from('user_subscriptions')
              .update({ status: 'cancelled', cancelled_at: new Date().toISOString(), updated_at: new Date().toISOString() })
              .eq('id', rzpSub.subscription_id);

            await supabase
              .from('razorpay_subscriptions')
              .update({ auto_renew_status: 'cancelled', updated_at: new Date().toISOString() })
              .eq('razorpay_subscription_id', rzpSubId);

            await supabase.from('subscription_audit_logs').insert({
              user_id: rzpSub.user_id,
              subscription_id: rzpSub.subscription_id,
              action: 'webhook_cancelled',
              details: 'Subscription cancelled successfully via webhook.'
            });
          }
          break;
        }

        case 'subscription.completed': {
          const entity = payload.payload.subscription.entity;
          const rzpSubId = entity.id as string;

          const { data: rzpSub } = await supabase
            .from('razorpay_subscriptions')
            .select('subscription_id, user_id')
            .eq('razorpay_subscription_id', rzpSubId)
            .maybeSingle();

          if (rzpSub) {
            await supabase
              .from('user_subscriptions')
              .update({ status: 'expired', auto_renew: false, updated_at: new Date().toISOString() })
              .eq('id', rzpSub.subscription_id);

            await supabase
              .from('razorpay_subscriptions')
              .update({ auto_renew_status: 'completed', auto_renew_enabled: false, updated_at: new Date().toISOString() })
              .eq('razorpay_subscription_id', rzpSubId);

            await supabase.from('subscription_audit_logs').insert({
              user_id: rzpSub.user_id,
              subscription_id: rzpSub.subscription_id,
              action: 'webhook_completed',
              details: `Subscription completed (all billing cycles exhausted). Razorpay subscription: ${rzpSubId}.`
            });
          }
          break;
        }

        case 'refund.created': {
          const entity = payload.payload.refund.entity;
          const rzpPaymentId = entity.payment_id;
          const rzpRefundId = entity.id;
          const amount = (entity.amount || 0) / 100;
          const currency = entity.currency || 'INR';

          const { data: payment } = await supabase
            .from('payments')
            .select('id, user_id, subscription_id')
            .eq('gateway_payment_id', rzpPaymentId)
            .maybeSingle();

          if (payment) {
            const { data: existingRefund } = await supabase
              .from('payment_refunds')
              .select('id')
              .eq('razorpay_refund_id', rzpRefundId)
              .maybeSingle();

            if (!existingRefund) {
              await supabase.from('payment_refunds').insert({
                payment_id: payment.id,
                razorpay_payment_id: rzpPaymentId,
                razorpay_refund_id: rzpRefundId,
                amount,
                currency,
                status: 'pending',
                idempotency_key: `webhook_ref_${rzpRefundId}`,
                reason: entity.notes?.reason || 'Razorpay refund created webhook',
                created_by: payment.user_id,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              });
            }

            await supabase.from('subscription_audit_logs').insert({
              user_id: payment.user_id,
              subscription_id: payment.subscription_id,
              action: 'webhook_refund_created',
              details: `Webhook refund.created received for Payment ${payment.id}: Refund ${rzpRefundId}, Amount ₹${amount}.`
            });
          }
          break;
        }

        case 'refund.processed': {
          const entity = payload.payload.refund.entity;
          const rzpPaymentId = entity.payment_id;
          const rzpRefundId = entity.id;
          const rawRefPaise = Number(entity.amount || 0);
          const refCurrency = String(entity.currency || 'INR').toUpperCase();
          if (!Number.isSafeInteger(rawRefPaise) || rawRefPaise <= 0 || refCurrency !== 'INR') {
            await supabase.from('payment_reconciliation_findings').insert({
              discrepancy_type: refCurrency !== 'INR' ? 'CURRENCY_MISMATCH' : 'AMOUNT_MISMATCH',
              payment_id: rzpPaymentId,
              expected_state: 'positive INR refund paise',
              actual_state: `${String(entity.amount)} ${refCurrency}`,
              details: { eventId, rzpRefundId },
            });
            break;
          }
          const refundPaise = BigInt(rawRefPaise);
          const amount = Number(refundPaise / 100n) + Number(refundPaise % 100n) / 100;
          const now = new Date().toISOString();

          const { data: payment } = await supabase
            .from('payments')
            .select('id, user_id, amount, subscription_id')
            .eq('gateway_payment_id', rzpPaymentId)
            .maybeSingle();

          if (payment) {
            // Upsert / update payment_refunds
            const { data: existingRefund } = await supabase
              .from('payment_refunds')
              .select('id')
              .eq('razorpay_refund_id', rzpRefundId)
              .maybeSingle();

            if (existingRefund) {
              await supabase
                .from('payment_refunds')
                .update({ status: 'processed', updated_at: now })
                .eq('id', existingRefund.id);
            } else {
              await supabase.from('payment_refunds').insert({
                payment_id: payment.id,
                razorpay_payment_id: rzpPaymentId,
                razorpay_refund_id: rzpRefundId,
                amount,
                currency: refCurrency,
                status: 'processed',
                idempotency_key: `webhook_ref_${rzpRefundId}`,
                reason: entity.notes?.reason || 'Razorpay refund processed webhook',
                created_by: payment.user_id,
                created_at: now,
                updated_at: now,
              });
            }

            // Check total refunded in exact integer paise
            const { data: allRefunds } = await supabase
              .from('payment_refunds')
              .select('amount, status')
              .eq('payment_id', payment.id);

            const totalRefundedPaise = (allRefunds || [])
              .filter((r) => r.status === 'processed')
              .reduce((sum, r) => sum + (parseAmountToPaise(r.amount) ?? 0n), 0n);

            const paymentPaise = parseAmountToPaise(payment.amount) ?? 0n;
            if (totalRefundedPaise > paymentPaise) {
              await supabase.from('payment_reconciliation_findings').insert({
                discrepancy_type: 'AMOUNT_MISMATCH',
                payment_id: payment.id,
                expected_state: `<= ${paymentPaise.toString()} paise`,
                actual_state: `${totalRefundedPaise.toString()} paise refunded`,
                details: { eventId, rzpRefundId, reason: 'webhook_refund_exceeds_payment' },
              });
            }

            const isFullRefund = paymentPaise > 0n && totalRefundedPaise >= paymentPaise;

            await supabase
              .from('payments')
              .update({
                status: isFullRefund ? 'refunded' : 'partially_refunded',
                updated_at: now,
              })
              .eq('id', payment.id);

            await supabase
              .from('billing_invoices')
              .update({
                status: isFullRefund ? 'refunded' : 'partially_refunded',
                updated_at: now,
              })
              .eq('payment_id', payment.id);

            if (isFullRefund && payment.subscription_id) {
              await supabase
                .from('user_subscriptions')
                .update({
                  status: 'cancelled',
                  cancelled_at: now,
                  auto_renew: false,
                  updated_at: now,
                })
                .eq('id', payment.subscription_id);
            }

            await supabase.from('subscription_audit_logs').insert({
              user_id: payment.user_id,
              subscription_id: payment.subscription_id,
              action: 'webhook_refund_processed',
              details: `Webhook refund.processed for Payment ${payment.id}: Refund ${rzpRefundId}, Amount ₹${amount}. Full refund: ${isFullRefund}.`
            });

            // Partner Revenue Attribution & Commission Reversal (Phase 15 - Completely non-blocking safe execution)
            try {
              await RefundReversalService.processRefundReversal({
                paymentId: payment.id,
                razorpayRefundId: rzpRefundId,
                refundAmountPaise: refundPaise,
                isFullRefund: isFullRefund,
                refundId: existingRefund?.id || null,
                reason: entity.notes?.reason || 'Razorpay webhook refund.processed'
              });
            } catch (reversalErr: any) {
              console.error('[refund.processed webhook] Partner commission reversal error (non-blocking):', reversalErr?.message || reversalErr);
            }
          }
          break;
        }

        case 'refund.failed': {
          const entity = payload.payload.refund.entity;
          const rzpPaymentId = entity.payment_id;
          const rzpRefundId = entity.id;

          const { data: payment } = await supabase
            .from('payments')
            .select('id, user_id, subscription_id')
            .eq('gateway_payment_id', rzpPaymentId)
            .maybeSingle();

          await supabase
            .from('payment_refunds')
            .update({ status: 'failed', updated_at: new Date().toISOString() })
            .eq('razorpay_refund_id', rzpRefundId);

          if (payment) {
            await supabase.from('subscription_audit_logs').insert({
              user_id: payment.user_id,
              subscription_id: payment.subscription_id,
              action: 'webhook_refund_failed',
              details: `Webhook refund.failed for Payment ${payment.id}: Refund ${rzpRefundId}.`
            });
          }
          break;
        }

        default:
          console.log(`[WEBHOOK] Unhandled event type: ${eventType} (event_id: ${eventId})`);
          break;
      }

      // Mark event as processed
      await supabase
        .from('razorpay_webhook_events')
        .update({ processed: true, processed_at: new Date().toISOString() })
        .eq('event_id', eventId);

      // Mark job as completed
      await supabase
        .from('webhook_processing_jobs')
        .update({
          status: 'completed',
          processed_at: new Date().toISOString(),
          locked_at: null,
          last_error: null
        })
        .eq('job_id', jobId);

    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      await supabase
        .from('razorpay_webhook_events')
        .update({ error_message: message })
        .eq('event_id', eventId);

      const maxAttempts = 5;
      if (attemptCount >= maxAttempts) {
        await supabase
          .from('webhook_processing_jobs')
          .update({
            status: 'dead_letter',
            last_error: message,
            locked_at: null
          })
          .eq('job_id', jobId);
      } else {
        const backoffSeconds = Math.pow(2, attemptCount) * 10;
        const nextRetryAt = new Date(Date.now() + backoffSeconds * 1000);
        await supabase
          .from('webhook_processing_jobs')
          .update({
            status: 'failed',
            last_error: message,
            next_retry_at: nextRetryAt.toISOString(),
            locked_at: null
          })
          .eq('job_id', jobId);
      }

      throw err;
    }
  }

  /**
   * Run daily cron routines for subscription expiry checks and reminders dispatch.
   */
  static async runDailySubscriptionCron(): Promise<{ expiredCount: number; cancelledCount: number; reminderCount: number }> {
    const supabase = getAdminClient();
    const now = new Date();
    const isoNow = now.toISOString();

    // 1. Process expirations for active and renewal_pending subscriptions past ends_at
    const { data: expiredSubs, error: expErr } = await supabase
      .from('user_subscriptions')
      .select('id, user_id, plan_id, auto_renew')
      .in('status', ['active', 'renewal_pending'])
      .lt('ends_at', isoNow);

    if (expErr) throw expErr;

    let expiredCount = 0;
    if (expiredSubs && expiredSubs.length > 0) {
      for (const sub of expiredSubs) {
        const { error: updErr } = await supabase
          .from('user_subscriptions')
          .update({
            status: 'expired',
            updated_at: isoNow
          })
          .eq('id', sub.id);

        if (!updErr) {
          expiredCount++;
          // Audit log
          await supabase.from('subscription_audit_logs').insert({
            user_id: sub.user_id,
            subscription_id: sub.id,
            action: 'cron_expire',
            details: `Subscription expired by daily cron check. Auto-renew status was: ${sub.auto_renew}.`
          });
        }
      }
    }

    // 1b. Process expirations for grace_period subscriptions where 24h grace_period_end has elapsed
    const { data: expiredGraceSubs, error: graceErr } = await supabase
      .from('user_subscriptions')
      .select('id, user_id, plan_id, auto_renew')
      .eq('status', 'grace_period')
      .lte('grace_period_end', isoNow);

    if (graceErr) throw graceErr;

    if (expiredGraceSubs && expiredGraceSubs.length > 0) {
      for (const sub of expiredGraceSubs) {
        const { error: updErr } = await supabase
          .from('user_subscriptions')
          .update({
            status: 'expired',
            payment_status: 'failed',
            updated_at: isoNow
          })
          .eq('id', sub.id);

        if (!updErr) {
          expiredCount++;
          await supabase.from('subscription_audit_logs').insert({
            user_id: sub.user_id,
            subscription_id: sub.id,
            action: 'grace_period_expired_lock',
            details: `24-hour billing grace period elapsed. Subscription locked and marked expired.`
          });
        }
      }
    }

    // 2. Process scheduled cancellations (cancel_at_period_end) that reached/passed ends_at
    const { data: cancelSubs, error: cancelErr } = await supabase
      .from('user_subscriptions')
      .select('id, user_id, plan_id, auto_renew')
      .eq('status', 'cancel_at_period_end')
      .lte('ends_at', isoNow);

    if (cancelErr) throw cancelErr;

    let cancelledCount = 0;
    if (cancelSubs && cancelSubs.length > 0) {
      for (const sub of cancelSubs) {
        const { error: updErr } = await supabase
          .from('user_subscriptions')
          .update({
            status: 'cancelled',
            cancelled_at: isoNow,
            updated_at: isoNow
          })
          .eq('id', sub.id);

        if (!updErr) {
          cancelledCount++;
          await supabase.from('subscription_audit_logs').insert({
            user_id: sub.user_id,
            subscription_id: sub.id,
            action: 'cron_cancel_at_period_end',
            details: `Scheduled cancellation completed at period end by daily cron.`
          });
        }
      }
    }

    // 3. Process renewal reminders (subscriptions expiring in exactly 3 days)
    const threeDaysFromNowStart = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const threeDaysFromNowEnd = new Date(threeDaysFromNowStart.getTime() + 24 * 60 * 60 * 1000);

    const { data: reminderSubs, error: remErr } = await supabase
      .from('user_subscriptions')
      .select('id, user_id, plan_id, subscription_plans(name)')
      .eq('status', 'active')
      .gte('ends_at', threeDaysFromNowStart.toISOString())
      .lte('ends_at', threeDaysFromNowEnd.toISOString());

    if (remErr) throw remErr;

    let reminderCount = 0;
    if (reminderSubs && reminderSubs.length > 0) {
      for (const sub of reminderSubs) {
        const planName = (sub as any).subscription_plans?.name || 'mock practice';
        await supabase.from('subscription_audit_logs').insert({
          user_id: sub.user_id,
          subscription_id: sub.id,
          action: 'reminder_dispatched',
          details: `Subscription renewal reminder dispatched for plan "${planName}". Expiry in 3 days.`
        });
        reminderCount++;
      }
    }

    return { expiredCount, cancelledCount, reminderCount };
  }
}
