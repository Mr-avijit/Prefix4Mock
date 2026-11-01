// app/api/subscription/details/route.ts
// NOTE: Do NOT import SubscriptionService here — it pulls in the Razorpay SDK
// which throws at module-init time if RAZORPAY_KEY_ID env var is absent.
// All data is fetched directly via Supabase instead.
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // 1. Fetch User Primary Role
    const { data: rolesData } = await supabase
      .from('user_roles')
      .select('roles(code)')
      .eq('user_id', user.id)
      .maybeSingle();

    const userRole = (rolesData as any)?.roles?.code || 'student';

    // 2. Fetch System Settings directly (avoids SubscriptionService / Razorpay import)
    const { data: settingsRows } = await supabase
      .from('system_settings')
      .select('key, value');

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
    if (settingsRows) {
      settingsRows.forEach((item: any) => {
        let val: any = item.value;
        if (typeof val === 'string') {
          try { val = JSON.parse(val); } catch {}
        }
        settings[item.key] = val;
      });
    }

    // 3. Fetch Plans & Durations matching User Role Visibility
    const { data: plansData } = await supabase
      .from('subscription_plans')
      .select(`
        *,
        durations:subscription_plan_durations(*)
      `)
      .eq('is_archived', false)
      .in('visibility_type', ['both', userRole.toLowerCase()])
      .order('display_order', { ascending: true });

    // 4. Fetch User Subscription History & Find Active
    const { data: userSubs } = await supabase
      .from('user_subscriptions')
      .select(`
        *,
        plan:subscription_plans(*),
        duration:subscription_plan_durations(*),
        razorpay_subscriptions(*)
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    // Find primary active subscription
    const activeSub = userSubs?.find((s: any) =>
      ['active', 'grace_period', 'renewal_pending', 'cancel_at_period_end'].includes(s.status)
    ) || userSubs?.[0];

    // Fetch user entitlement dynamically to bypass module-init Razorpay checks
    let entitlementObj = null;
    try {
      const { SubscriptionService } = require('@/lib/services/subscription.service');
      entitlementObj = await SubscriptionService.getSubscriptionEntitlement(user.id);
    } catch (e: any) {
      console.error('[details] Failed to get user subscription entitlement:', e.message);
    }

    // Build userSub response object
    let userSubObj: Record<string, any> = {
      planName: 'Free Plan',
      status: 'FREE',
      remainingDays: 0,
      renewalDate: '—',
      currentDuration: '—',
      currentCost: '₹0',
      purchasedOn: '—',
      expiresOn: '—',
      monthlyCost: '₹0 / mo',
      lifetimeSavings: '₹0',
      progressPercent: 0,
      progressText: '0 / 0 Days',
      paymentMethod: null
    };

    if (activeSub && activeSub.plan) {
      const now = Date.now();
      const ends = activeSub.ends_at ? new Date(activeSub.ends_at).getTime() : null;
      const starts = activeSub.starts_at ? new Date(activeSub.starts_at).getTime() : null;

      let remainingDays = 0;
      let progressPercent = 0;
      let progressText = '0 / 0 Days';

      const isLifetime = activeSub.duration_type?.toLowerCase() === 'lifetime';
      if (isLifetime) {
        remainingDays = 99999;
        progressPercent = 0;
        progressText = 'Lifetime';
      } else if (ends && starts) {
        const totalDuration = ends - starts;
        const elapsedDuration = now - starts;

        const progress = totalDuration > 0 ? (elapsedDuration / totalDuration) : 0;
        progressPercent = Math.min(100, Math.max(0, Math.round(progress * 100)));

        if (now >= ends || activeSub.status === 'expired') {
          progressPercent = 100;
        }

        const totalDays = Math.max(1, Math.ceil(totalDuration / (1000 * 60 * 60 * 24)));
        const elapsedDays = Math.min(totalDays, Math.max(0, Math.floor(elapsedDuration / (1000 * 60 * 60 * 24))));
        progressText = `${elapsedDays} / ${totalDays} Days`;
        remainingDays = Math.max(0, Math.ceil((ends - now) / (1000 * 60 * 60 * 24)));
      }

      const baseCost = Number(activeSub.price || 0);
      const durMap: Record<string, number> = { '1m': 1, '3m': 3, '6m': 6, '12m': 12 };
      const months = durMap[activeSub.duration_type] || 1;
      const monthlyCostStr = activeSub.duration_type === 'lifetime'
        ? '₹0 / mo'
        : `₹${Math.round(baseCost / months)} / mo`;

      let paymentMethodObj = null;
      const rzpMapping = activeSub.razorpay_subscriptions?.[0];
      if (rzpMapping) {
        paymentMethodObj = {
          type: 'Card',
          card_brand: rzpMapping.last_renewal_payment_id ? 'Razorpay' : 'Unknown',
          card_last4: '****',
          bank_name: 'On File',
          razorpay_payment_id: rzpMapping.last_renewal_payment_id || '—',
          razorpay_order_id: rzpMapping.razorpay_subscription_id || '—'
        };
      }

      const actualAutoRenew = activeSub.auto_renew && 
                              rzpMapping && 
                              rzpMapping.auto_renew_enabled && 
                              ['active', 'created', 'authenticated'].includes(rzpMapping.auto_renew_status);

      const savings = activeSub.duration
        ? Math.max(0, Number(activeSub.duration.original_price || 0) - Number(activeSub.duration.discount_price || 0))
        : 0;

      userSubObj = {
        id: activeSub.id,
        plan_id: activeSub.plan_id,
        tier_rank: activeSub.plan?.tier_rank || 0,
        planName: activeSub.plan.name,
        status: activeSub.status.toUpperCase(),
        remainingDays,
        renewalDate: activeSub.ends_at ? new Date(activeSub.ends_at).toISOString().split('T')[0] : '—',
        currentDuration: activeSub.duration_type?.toUpperCase() === 'LIFETIME'
          ? 'Lifetime'
          : `${(activeSub.duration_type || '').replace('m', '')} Month(s)`,
        currentCost: `₹${baseCost.toLocaleString('en-IN')}`,
        purchasedOn: activeSub.starts_at ? new Date(activeSub.starts_at).toISOString().split('T')[0] : '—',
        expiresOn: activeSub.ends_at ? new Date(activeSub.ends_at).toISOString().split('T')[0] : '—',
        monthlyCost: monthlyCostStr,
        lifetimeSavings: savings > 0 ? `₹${savings.toLocaleString('en-IN')}` : '₹0',
        progressPercent,
        progressText,
        paymentMethod: paymentMethodObj,
        autoRenew: !!actualAutoRenew
      };
    }

    if (entitlementObj) {
      if (entitlementObj.state === 'FREE_TRIAL') {
        userSubObj = {
          planName: '14-Day Free Trial',
          status: 'FREE_TRIAL',
          remainingDays: entitlementObj.trialDaysRemaining,
          renewalDate: entitlementObj.endsAt ? entitlementObj.endsAt.split('T')[0] : '—',
          currentDuration: '14 Days Trial',
          currentCost: '₹0',
          purchasedOn: entitlementObj.startsAt ? entitlementObj.startsAt.split('T')[0] : '—',
          expiresOn: entitlementObj.endsAt ? entitlementObj.endsAt.split('T')[0] : '—',
          monthlyCost: '₹0 / mo',
          lifetimeSavings: '₹0',
          progressPercent: Math.round(((14 - entitlementObj.trialDaysRemaining) / 14) * 100),
          progressText: `${14 - entitlementObj.trialDaysRemaining} / 14 Days`,
          paymentMethod: null
        };
      } else if (entitlementObj.state === 'SUSPENDED') {
        userSubObj = {
          id: activeSub?.id,
          planName: entitlementObj.plan?.name || 'Suspended Plan',
          status: 'SUSPENDED',
          remainingDays: 0,
          renewalDate: '—',
          currentDuration: '—',
          currentCost: entitlementObj.plan ? `₹${entitlementObj.plan.price}` : '₹0',
          purchasedOn: entitlementObj.startsAt ? entitlementObj.startsAt.split('T')[0] : '—',
          expiresOn: entitlementObj.endsAt ? entitlementObj.endsAt.split('T')[0] : '—',
          monthlyCost: '—',
          lifetimeSavings: '₹0',
          progressPercent: 0,
          progressText: 'Suspended',
          paymentMethod: null
        };
      } else if (entitlementObj.state === 'CANCELLED') {
        userSubObj = {
          planName: entitlementObj.plan?.name || 'Cancelled Plan',
          status: 'CANCELLED',
          remainingDays: 0,
          renewalDate: '—',
          currentDuration: '—',
          currentCost: '₹0',
          purchasedOn: '—',
          expiresOn: '—',
          monthlyCost: '₹0 / mo',
          lifetimeSavings: '₹0',
          progressPercent: 100,
          progressText: 'Cancelled',
          paymentMethod: null
        };
      } else if (entitlementObj.state === 'EXPIRED') {
        userSubObj = {
          planName: entitlementObj.plan?.name || 'Expired Plan',
          status: 'EXPIRED',
          remainingDays: 0,
          renewalDate: '—',
          currentDuration: '—',
          currentCost: '₹0',
          purchasedOn: '—',
          expiresOn: '—',
          monthlyCost: '₹0 / mo',
          lifetimeSavings: '₹0',
          progressPercent: 100,
          progressText: 'Expired',
          paymentMethod: null
        };
      }
    }

    // 5. Fetch Invoice History
    const { data: invoices } = await supabase
      .from('billing_invoices')
      .select('*')
      .eq('user_id', user.id)
      .order('invoice_date', { ascending: false });

    // 6. Fetch Payments History
    const { data: payments } = await supabase
      .from('payments')
      .select(`
        *,
        subscription:user_subscriptions(plan:subscription_plans(name))
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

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

    const formattedPayments = (payments || []).map((p: any) => ({
      id: p.id,
      payment_id: p.gateway_payment_id || p.id || '—',
      gateway: p.gateway || 'Razorpay',
      gateway_order_id: p.gateway_order_id || '—',
      payment_method: formatPaymentMethod(p.payment_method),
      status: (p.status || 'unknown').toUpperCase(),
      amount: `₹${Number(p.amount || 0).toFixed(2)}`,
      date: p.created_at ? new Date(p.created_at).toLocaleString('en-IN') : '—',
      plan_name: (p as any).subscription?.plan?.name || 'Subscription Plan'
    }));

    // 7. Fetch Upcoming Bill (4 days before expiry or scheduled auto-renewal)
    const { data: upcomingBillRec } = await supabase
      .from('upcoming_bills')
      .select('*, subscription_plans(name)')
      .eq('user_id', user.id)
      .eq('status', 'upcoming')
      .order('expected_billing_date', { ascending: true })
      .limit(1)
      .maybeSingle();

    let upcomingBillObj = null;
    if (upcomingBillRec) {
      upcomingBillObj = {
        planName: upcomingBillRec.subscription_plans?.name || 'Subscription Package',
        duration: upcomingBillRec.duration_type === 'lifetime'
          ? 'Lifetime'
          : `${upcomingBillRec.duration_type.replace('m', '')} Month(s)`,
        billingDate: upcomingBillRec.expected_billing_date ? new Date(upcomingBillRec.expected_billing_date).toISOString().split('T')[0] : '—',
        amount: `₹${Number(upcomingBillRec.expected_amount || 0).toLocaleString('en-IN')}`,
        gst: `₹${Number(upcomingBillRec.gst || 0).toLocaleString('en-IN')}`,
        discount: `₹${Number(upcomingBillRec.discount || 0).toLocaleString('en-IN')}`,
        paymentMethod: upcomingBillRec.expected_payment_method || 'UPI/Auto Mandate',
        autoRenew: upcomingBillRec.auto_renew,
        status: upcomingBillRec.status.toUpperCase()
      };
    }

    // Background reconciliation of historical NULL payment methods (dynamic import to avoid build env errors)
    try {
      const { SubscriptionService } = require('@/lib/services/subscription.service');
      SubscriptionService.reconcileHistoricalPayments().catch((err: any) => {
        console.error('[reconcileHistoricalPayments] Background task failed:', err.message);
      });
    } catch (importErr: any) {
      console.warn('[reconcileHistoricalPayments] Failed to import SubscriptionService:', importErr.message);
    }

    return NextResponse.json({
      role: userRole,
      settings,
      plans: plansData || [],
      userSub: userSubObj,
      invoices: invoices || [],
      payments: formattedPayments,
      upcomingBill: upcomingBillObj,
      entitlement: entitlementObj
    });

  } catch (err: any) {
    console.error('[/api/subscription/details] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
