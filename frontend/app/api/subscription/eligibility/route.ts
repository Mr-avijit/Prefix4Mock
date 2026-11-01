// app/api/subscription/eligibility/route.ts
// Server-authoritative plan purchase eligibility engine.
// Returns purchase state and calculated payable amount for a given plan+duration.
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { SubscriptionService } from '@/lib/services/subscription.service';

type EligibilityAction =
  | 'AVAILABLE'
  | 'CURRENT_ACTIVE'
  | 'EARLY_RENEWAL'
  | 'UPGRADE'
  | 'DOWNGRADE_BLOCKED'
  | 'LIFETIME_LOCKED'
  | 'ALREADY_OWNED'
  | 'EXPIRED'
  | 'UNAVAILABLE';

interface EligibilityResult {
  eligible: boolean;
  action: EligibilityAction;
  reason: string;
  currentPlan: any;
  currentDuration: string | null;
  targetPlan: any;
  targetDuration: string;
  originalPrice: number;
  credit: number;
  payableAmount: number;
  remainingDays: number;
  remainingRatio: number;
  creditApplied: boolean; // whether the 60% rule allowed credit
}

// Duration hierarchy weights
const DURATION_WEIGHT: Record<string, number> = {
  '1m': 1, '3m': 2, '6m': 3, '12m': 4, 'lifetime': 5,
};

const EARLY_RENEWAL_DAYS = 30;
const CREDIT_THRESHOLD_RATIO = 0.60; // 60% validity threshold

export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const planId = searchParams.get('planId');
  const durationType = searchParams.get('durationType');

  if (!planId || !durationType) {
    return NextResponse.json({
      error: 'planId and durationType are required query parameters.',
    }, { status: 400 });
  }

  const db = createAdminClient();
  const now = Date.now();

  try {
    // 1. Fetch target plan + duration
    const { data: targetPlan, error: planErr } = await db
      .from('subscription_plans')
      .select('*, subscription_plan_durations(*)')
      .eq('id', planId)
      .eq('status', 'active')
      .single();

    if (planErr || !targetPlan) {
      return NextResponse.json({
        eligible: false,
        action: 'UNAVAILABLE' as EligibilityAction,
        reason: 'Target plan not found or not active.',
        originalPrice: 0,
        credit: 0,
        payableAmount: 0,
      }, { status: 200 }); // 200 with ineligible result
    }

    const targetDuration = (targetPlan.subscription_plan_durations || [])
      .find((d: any) => d.duration_type === durationType);

    if (!targetDuration) {
      return NextResponse.json({
        eligible: false,
        action: 'UNAVAILABLE' as EligibilityAction,
        reason: `Duration '${durationType}' not found on this plan.`,
        originalPrice: 0,
        credit: 0,
        payableAmount: 0,
      }, { status: 200 });
    }

    const targetPrice = Number(targetDuration.discount_price);
    const targetTierRank = Number(targetPlan.tier_rank || 0);
    const targetDurationWeight = DURATION_WEIGHT[durationType] || 0;

    // Check if the user is suspended
    const entitlement = await SubscriptionService.getSubscriptionEntitlement(user.id);
    if (entitlement.state === 'SUSPENDED') {
      return NextResponse.json({
        eligible: false,
        action: 'UNAVAILABLE' as EligibilityAction,
        reason: 'Your subscription is suspended. Checkout is unavailable.',
        originalPrice: targetPrice,
        credit: 0,
        payableAmount: targetPrice,
        remainingDays: 0,
        remainingRatio: 0,
        creditApplied: false,
      } as EligibilityResult, { status: 200 });
    }

    // 2. Fetch user's current active subscription
    const { data: activeSub } = await db
      .from('user_subscriptions')
      .select('*, subscription_plans!inner(*)')
      .eq('user_id', user.id)
      .in('status', ['active', 'grace_period', 'renewal_pending', 'cancel_at_period_end'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    // 3. No active subscription → simple AVAILABLE
    if (!activeSub) {
      return NextResponse.json({
        eligible: true,
        action: 'AVAILABLE',
        reason: 'No active subscription. Purchase available.',
        currentPlan: null,
        currentDuration: null,
        targetPlan,
        targetDuration: durationType,
        originalPrice: targetPrice,
        credit: 0,
        payableAmount: targetPrice,
        remainingDays: 0,
        remainingRatio: 0,
        creditApplied: false,
      } as EligibilityResult, { status: 200 });
    }

    const currentPlan = activeSub.subscription_plans;
    const currentTierRank = Number(currentPlan?.tier_rank || 0);
    const currentDurationType = activeSub.duration_type || '1m';
    const currentDurationWeight = DURATION_WEIGHT[currentDurationType] || 0;
    const paidPrice = Number(activeSub.price || 0);

    // Calculate remaining time
    const endsAtMs = activeSub.ends_at ? new Date(activeSub.ends_at).getTime() : null;
    const startsAtMs = activeSub.starts_at ? new Date(activeSub.starts_at).getTime() : null;

    let remainingMs = 0;
    let totalDurationMs = 0;
    let remainingDays = 0;
    let remainingRatio = 0;

    if (endsAtMs && startsAtMs) {
      remainingMs = Math.max(0, endsAtMs - now);
      totalDurationMs = Math.max(1, endsAtMs - startsAtMs);
      remainingDays = Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
      remainingRatio = remainingMs / totalDurationMs;
    }

    // ── RULE A: LIFETIME LOCK ─────────────────────────────────────────
    if (currentDurationType === 'lifetime') {
      return NextResponse.json({
        eligible: false,
        action: 'LIFETIME_LOCKED',
        reason: 'You own a Lifetime plan. No further purchase is possible.',
        currentPlan,
        currentDuration: currentDurationType,
        targetPlan,
        targetDuration: durationType,
        originalPrice: targetPrice,
        credit: 0,
        payableAmount: 0,
        remainingDays,
        remainingRatio,
        creditApplied: false,
      } as EligibilityResult, { status: 200 });
    }

    // ── TIER DOWNGRADE BLOCK ─────────────────────────────────────────
    // Block if: both plans have meaningful tier_rank AND target is lower
    if (currentTierRank > 0 && targetTierRank > 0 && targetTierRank < currentTierRank) {
      return NextResponse.json({
        eligible: false,
        action: 'DOWNGRADE_BLOCKED',
        reason: `Downgrading from a higher-tier plan (tier ${currentTierRank}) to a lower-tier plan (tier ${targetTierRank}) is not permitted during an active subscription.`,
        currentPlan,
        currentDuration: currentDurationType,
        targetPlan,
        targetDuration: durationType,
        originalPrice: targetPrice,
        credit: 0,
        payableAmount: 0,
        remainingDays,
        remainingRatio,
        creditApplied: false,
      } as EligibilityResult, { status: 200 });
    }

    // ── DURATION DOWNGRADE BLOCK (same plan or same tier) ────────────
    const isSamePlan = activeSub.plan_id === planId;
    const isSameTier = currentTierRank === targetTierRank && currentTierRank > 0;

    if ((isSamePlan || isSameTier) && targetDurationWeight < currentDurationWeight) {
      return NextResponse.json({
        eligible: false,
        action: 'DOWNGRADE_BLOCKED',
        reason: `Downgrading from ${currentDurationType} to ${durationType} is not permitted during an active billing cycle.`,
        currentPlan,
        currentDuration: currentDurationType,
        targetPlan,
        targetDuration: durationType,
        originalPrice: targetPrice,
        credit: 0,
        payableAmount: 0,
        remainingDays,
        remainingRatio,
        creditApplied: false,
      } as EligibilityResult, { status: 200 });
    }

    // ── RULE B: SAME DURATION + SAME PLAN → ALREADY_OWNED / EARLY_RENEWAL ──
    if (isSamePlan && durationType === currentDurationType) {
      if (remainingDays > EARLY_RENEWAL_DAYS) {
        return NextResponse.json({
          eligible: false,
          action: 'CURRENT_ACTIVE',
          reason: `This plan and duration is already active with ${remainingDays} days remaining. Early renewal is available within the last ${EARLY_RENEWAL_DAYS} days.`,
          currentPlan,
          currentDuration: currentDurationType,
          targetPlan,
          targetDuration: durationType,
          originalPrice: targetPrice,
          credit: 0,
          payableAmount: targetPrice,
          remainingDays,
          remainingRatio,
          creditApplied: false,
        } as EligibilityResult, { status: 200 });
      }
      // Within early renewal window
      return NextResponse.json({
        eligible: true,
        action: 'EARLY_RENEWAL',
        reason: `Early renewal: ${remainingDays} days remaining.`,
        currentPlan,
        currentDuration: currentDurationType,
        targetPlan,
        targetDuration: durationType,
        originalPrice: targetPrice,
        credit: 0,
        payableAmount: targetPrice,
        remainingDays,
        remainingRatio,
        creditApplied: false,
      } as EligibilityResult, { status: 200 });
    }

    // ── RULE C: UPGRADE (higher tier or longer duration) ─────────────────
    // Proration with 60% validity threshold
    let credit = 0;
    let creditApplied = false;

    if (paidPrice > 0 && totalDurationMs > 0) {
      // 60% RULE:
      // If remainingRatio < 0.60 (subscription is more than 40% consumed),
      // apply proration credit for unused portion.
      // If remainingRatio >= 0.60 (subscription is fresh, less than 40% consumed),
      // no credit — user should not get a near-full refund for upgrading immediately.
      if (remainingRatio < CREDIT_THRESHOLD_RATIO) {
        credit = Number((paidPrice * remainingRatio).toFixed(2));
        credit = Math.max(0, Math.min(credit, paidPrice));
        creditApplied = true;
      }
      // If remainingRatio >= 0.60: credit = 0, creditApplied = false
    }

    const payableAmount = Number(Math.max(0, targetPrice - credit).toFixed(2));

    return NextResponse.json({
      eligible: true,
      action: 'UPGRADE',
      reason: creditApplied
        ? `Upgrade available. Unused credit of ₹${credit} applied (${Math.round(remainingRatio * 100)}% remaining, below 60% threshold).`
        : `Upgrade available at full price (${Math.round(remainingRatio * 100)}% remaining — above 60% threshold, no credit applied).`,
      currentPlan,
      currentDuration: currentDurationType,
      targetPlan,
      targetDuration: durationType,
      originalPrice: targetPrice,
      credit,
      payableAmount,
      remainingDays,
      remainingRatio: Number(remainingRatio.toFixed(4)),
      creditApplied,
    } as EligibilityResult, { status: 200 });

  } catch (err: any) {
    console.error('[eligibility] Error:', err.message);
    return NextResponse.json({
      success: false,
      code: 'ELIGIBILITY_CHECK_FAILED',
      error: err.message,
    }, { status: 500 });
  }
}
