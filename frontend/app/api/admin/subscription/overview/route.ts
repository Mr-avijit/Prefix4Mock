// app/api/admin/subscription/overview/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await CouponService.isAdmin(user.id))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const db = createAdminClient();
  try {
    const now = new Date();
    // Last 30 days window
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    // 6 months back for revenue trend
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString();

    // =========================================
    // 1. KPIs — all via server-side count queries
    // =========================================
    const [
      { count: activePlansCount },
      { count: totalSubscribers },
      { count: activeSubscriptions },
      { count: expiredSubscriptions },
      { count: pendingRenewals }
    ] = await Promise.all([
      db.from('subscription_plans').select('id', { count: 'exact', head: true }).eq('status', 'active'),
      db.from('user_subscriptions').select('id', { count: 'exact', head: true }),
      db.from('user_subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'active'),
      db.from('user_subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'expired'),
      db.from('user_subscriptions').select('id', { count: 'exact', head: true }).in('status', ['renewal_pending', 'grace_period'])
    ]);

    // Monthly revenue — last 30 days
    const { data: revData } = await db
      .from('payments')
      .select('amount')
      .in('status', ['paid', 'success'])
      .gte('created_at', thirtyDaysAgo);

    const monthlyRevenue = (revData || []).reduce((acc, row) => acc + Number(row.amount), 0);

    // =========================================
    // 2. Recent Activities — from subscription_audit_logs
    // =========================================
    const { data: auditLogs } = await db
      .from('subscription_audit_logs')
      .select('id, user_id, subscription_id, action, details, created_at')
      .order('created_at', { ascending: false })
      .limit(8);

    // Fetch user details for audit logs
    const auditUserIds = Array.from(new Set((auditLogs || []).map(l => l.user_id).filter(Boolean)));
    let auditUserMap: Record<string, { full_name: string; email: string }> = {};
    if (auditUserIds.length > 0) {
      const { data: auditUsers } = await db
        .from('users')
        .select('id, full_name, email')
        .in('id', auditUserIds);
      (auditUsers || []).forEach(u => { auditUserMap[u.id] = { full_name: u.full_name, email: u.email }; });
    }

    // Fetch subscription + plan details for audit logs
    const auditSubIds = Array.from(new Set((auditLogs || []).map(l => l.subscription_id).filter(Boolean)));
    let auditSubMap: Record<string, { plan_name: string; amount: number }> = {};
    if (auditSubIds.length > 0) {
      const { data: auditSubs } = await db
        .from('user_subscriptions')
        .select('id, price, subscription_plans(name)')
        .in('id', auditSubIds);
      (auditSubs || []).forEach((s: any) => {
        auditSubMap[s.id] = {
          plan_name: s.subscription_plans?.name || 'Unknown Plan',
          amount: Number(s.price || 0)
        };
      });
    }

    const recentActivities = (auditLogs || []).map(log => {
      const u = auditUserMap[log.user_id] || { full_name: 'System', email: '' };
      const sub = log.subscription_id ? auditSubMap[log.subscription_id] : null;
      return {
        id: log.id,
        full_name: u.full_name,
        email: u.email,
        plan_name: sub?.plan_name || 'N/A',
        amount: sub?.amount || 0,
        action: log.action,
        details: log.details,
        timestamp: log.created_at
      };
    });

    // =========================================
    // 3. Recent Renewals — actual paid payments, newest first
    // =========================================
    const { data: recentPayments } = await db
      .from('payments')
      .select('id, user_id, subscription_id, amount, created_at')
      .in('status', ['paid', 'success'])
      .order('created_at', { ascending: false })
      .limit(8);

    const renewalUserIds = Array.from(new Set((recentPayments || []).map(p => p.user_id).filter(Boolean)));
    let renewalUserMap: Record<string, { full_name: string }> = {};
    if (renewalUserIds.length > 0) {
      const { data: rnUsers } = await db
        .from('users')
        .select('id, full_name')
        .in('id', renewalUserIds);
      (rnUsers || []).forEach(u => { renewalUserMap[u.id] = { full_name: u.full_name }; });
    }

    const renewalSubIds = Array.from(new Set((recentPayments || []).map(p => p.subscription_id).filter(Boolean)));
    let renewalSubMap: Record<string, { plan_name: string }> = {};
    if (renewalSubIds.length > 0) {
      const { data: rnSubs } = await db
        .from('user_subscriptions')
        .select('id, subscription_plans(name)')
        .in('id', renewalSubIds);
      (rnSubs || []).forEach((s: any) => {
        renewalSubMap[s.id] = { plan_name: s.subscription_plans?.name || 'Unknown Plan' };
      });
    }

    const recentRenewals = (recentPayments || []).map(p => ({
      id: p.id,
      full_name: renewalUserMap[p.user_id]?.full_name || 'Unknown User',
      plan_name: p.subscription_id ? renewalSubMap[p.subscription_id]?.plan_name || 'Unknown Plan' : 'Manual',
      amount: Number(p.amount),
      date: p.created_at
    }));

    // =========================================
    // 4. Recent Expired — latest expired subscriptions
    // =========================================
    const { data: expiredSubs } = await db
      .from('user_subscriptions')
      .select('id, user_id, plan_id, ends_at, updated_at, subscription_plans(name)')
      .eq('status', 'expired')
      .order('updated_at', { ascending: false })
      .limit(8);

    const expiredUserIds = Array.from(new Set((expiredSubs || []).map(s => s.user_id).filter(Boolean)));
    let expiredUserMap: Record<string, { full_name: string }> = {};
    if (expiredUserIds.length > 0) {
      const { data: exUsers } = await db
        .from('users')
        .select('id, full_name')
        .in('id', expiredUserIds);
      (exUsers || []).forEach(u => { expiredUserMap[u.id] = { full_name: u.full_name }; });
    }

    const recentExpired = (expiredSubs || []).map((s: any) => ({
      id: s.id,
      full_name: expiredUserMap[s.user_id]?.full_name || 'Unknown User',
      plan_name: s.subscription_plans?.name || 'Unknown Plan',
      expired_at: s.ends_at || s.updated_at
    }));

    // =========================================
    // 5. Recent Payment Failures
    // =========================================
    const { data: failedPayments } = await db
      .from('payments')
      .select('id, user_id, subscription_id, amount, gateway_payment_id, created_at')
      .eq('status', 'failed')
      .order('created_at', { ascending: false })
      .limit(8);

    const failUserIds = Array.from(new Set((failedPayments || []).map(p => p.user_id).filter(Boolean)));
    let failUserMap: Record<string, { full_name: string }> = {};
    if (failUserIds.length > 0) {
      const { data: fUsers } = await db
        .from('users')
        .select('id, full_name')
        .in('id', failUserIds);
      (fUsers || []).forEach(u => { failUserMap[u.id] = { full_name: u.full_name }; });
    }

    const recentPaymentFailures = (failedPayments || []).map(p => ({
      id: p.id,
      full_name: failUserMap[p.user_id]?.full_name || 'Unknown User',
      amount: Number(p.amount),
      transaction_id: p.gateway_payment_id || `TRX-${p.id.slice(0, 8).toUpperCase()}`,
      failed_at: p.created_at
    }));

    // =========================================
    // 6. Subscription Status Distribution Chart
    // =========================================
    const { data: statusData } = await db
      .from('user_subscriptions')
      .select('status');

    const statusMap: Record<string, number> = {};
    (statusData || []).forEach(row => {
      const s = row.status || 'unknown';
      statusMap[s] = (statusMap[s] || 0) + 1;
    });

    const subscriptionStatusChart = Object.entries(statusMap).map(([status, count]) => ({ status, count }));

    // =========================================
    // 7. Revenue Trend — last 6 months grouped by month
    // =========================================
    const { data: revTrendData } = await db
      .from('payments')
      .select('amount, created_at')
      .in('status', ['paid', 'success'])
      .gte('created_at', sixMonthsAgo);

    // Group by year-month
    const revByMonth: Record<string, number> = {};
    (revTrendData || []).forEach(p => {
      const d = new Date(p.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      revByMonth[key] = (revByMonth[key] || 0) + Number(p.amount);
    });

    // Build last 6 months including months with 0 revenue
    const revenueTrend = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = d.toLocaleString('en-IN', { month: 'short', year: '2-digit' });
      revenueTrend.push({ month: key, label: monthLabel, revenue: Number((revByMonth[key] || 0).toFixed(2)) });
    }

    // =========================================
    // 8. Plan Performance Chart
    // =========================================
    const { data: planPerformanceRaw } = await db
      .from('user_subscriptions')
      .select('plan_id, status, price, subscription_plans(name)')
      .eq('status', 'active');

    const planPerfMap: Record<string, { plan_name: string; subscribers: number; revenue: number }> = {};
    (planPerformanceRaw || []).forEach((row: any) => {
      const name = row.subscription_plans?.name || 'Unknown Plan';
      if (!planPerfMap[name]) {
        planPerfMap[name] = { plan_name: name, subscribers: 0, revenue: 0 };
      }
      planPerfMap[name].subscribers += 1;
      planPerfMap[name].revenue += Number(row.price || 0);
    });
    const planPerformance = Object.values(planPerfMap).sort((a, b) => b.subscribers - a.subscribers);

    // =========================================
    // RESPONSE
    // =========================================
    return NextResponse.json({
      kpis: {
        activePlans: activePlansCount ?? 0,
        totalSubscribers: totalSubscribers ?? 0,
        activeSubscriptions: activeSubscriptions ?? 0,
        expiredSubscriptions: expiredSubscriptions ?? 0,
        monthlyRevenue: Number(monthlyRevenue.toFixed(2)),
        pendingRenewals: pendingRenewals ?? 0
      },
      recentActivities,
      recentRenewals,
      recentExpired,
      recentPaymentFailures,
      subscriptionStatusChart,
      revenueTrend,
      planPerformance
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
