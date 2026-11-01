// app/api/admin/subscription/subscribers/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';
import { SubscriptionService } from '@/lib/services/subscription.service';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await CouponService.isAdmin(user.id))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const db = createAdminClient();
  try {
    // Fetch subscriptions with linked plan details
    const { data: subs, error: subsErr } = await db
      .from('user_subscriptions')
      .select('*, subscription_plans(*)')
      .order('created_at', { ascending: false });

    if (subsErr) throw subsErr;

    const userIds = Array.from(new Set((subs || []).map(s => s.user_id)));

    // ────────────────────────────────────────────────────────────────────────
    // ROOT FIX: users table has NO full_name column.
    // Real name lives in user_profiles.display_name (or first_name + last_name).
    // phone lives in users.phone.
    // Role lives in user_roles → roles.code.
    // ────────────────────────────────────────────────────────────────────────
    let userProfiles: Record<string, {
      display_name: string;
      email: string;
      phone: string | null;
      role: string;
      avatar_url: string | null;
    }> = {};

    if (userIds.length > 0) {
      // Single batched join — no N+1
      const { data: profiles, error: profilesErr } = await db
        .from('users')
        .select(`
          id,
          email,
          phone,
          user_profiles!left(display_name, first_name, last_name, avatar_url),
          user_roles!left(roles!inner(code))
        `)
        .in('id', userIds);

      if (profilesErr) {
        console.error('[subscribers/GET] profiles fetch error:', profilesErr.message);
      }

      (profiles || []).forEach((p: any) => {
        // Resolve display name: prefer display_name, fall back to first+last
        const profile = Array.isArray(p.user_profiles)
          ? p.user_profiles[0]
          : p.user_profiles;

        let displayName = '';
        if (profile?.display_name) {
          displayName = profile.display_name;
        } else if (profile?.first_name || profile?.last_name) {
          displayName = [profile.first_name, profile.last_name].filter(Boolean).join(' ');
        }
        // displayName remains '' if genuinely no profile data

        // Resolve role
        const userRolesVal = p.user_roles;
        const jRole = Array.isArray(userRolesVal) ? userRolesVal[0]?.roles : userRolesVal?.roles;
        const roleStr = (jRole as any)?.code || 'student';

        userProfiles[p.id] = {
          display_name: displayName,
          email: p.email || '',
          phone: p.phone || null,
          role: roleStr,
          avatar_url: profile?.avatar_url || null,
        };
      });
    }

    // Fetch student_profiles and aspirant_profiles for class/exam context
    let studentProfiles: Record<string, { class_name: string | null }> = {};
    let aspirantProfiles: Record<string, { exam_name: string | null }> = {};

    if (userIds.length > 0) {
      const [studRes, aspRes] = await Promise.all([
        db
          .from('student_profiles')
          .select('user_id, classes!left(name)')
          .in('user_id', userIds),
        db
          .from('aspirant_profiles')
          .select('user_id, exams!left(name)')
          .in('user_id', userIds),
      ]);

      (studRes.data || []).forEach((sp: any) => {
        const cls = Array.isArray(sp.classes) ? sp.classes[0] : sp.classes;
        studentProfiles[sp.user_id] = { class_name: cls?.name || null };
      });

      (aspRes.data || []).forEach((ap: any) => {
        const ex = Array.isArray(ap.exams) ? ap.exams[0] : ap.exams;
        aspirantProfiles[ap.user_id] = { exam_name: ex?.name || null };
      });
    }

    const subscribersList = (subs || []).map(s => {
      const u = userProfiles[s.user_id];

      // Only show "No Name" if we genuinely have no profile data
      const fullName = u?.display_name || null;
      const email = u?.email || null;

      // Calculate remaining days dynamically
      let remainingDays = 0;
      if (s.status === 'active' && s.ends_at) {
        const diff = new Date(s.ends_at).getTime() - Date.now();
        remainingDays = Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
      } else if (!s.ends_at && s.status === 'active') {
        remainingDays = 9999; // Lifetime
      }

      // Class or exam context
      const role = u?.role || 'student';
      const classOrExam = role === 'aspirant'
        ? (aspirantProfiles[s.user_id]?.exam_name || null)
        : (studentProfiles[s.user_id]?.class_name || null);

      return {
        id: s.id,
        user_id: s.user_id,
        full_name: fullName,
        email: email,
        phone: u?.phone || null,
        avatar_url: u?.avatar_url || null,
        user_role: role,
        class_or_exam: classOrExam,
        plan_name: s.subscription_plans?.name || 'Unknown Plan',
        plan_id: s.plan_id,
        duration_type: s.duration_type || '1m',
        remaining_days: remainingDays,
        starts_at: s.starts_at,
        ends_at: s.ends_at || null,
        status: s.status,
        payment_status: s.payment_status || 'paid',
        auto_renew: s.auto_renew || false,
        created_at: s.created_at,
      };
    });

    // Also fetch all users for the manual-assign drawer
    const { data: allUsers } = await db
      .from('users')
      .select(`
        id,
        email,
        phone,
        user_profiles!left(display_name, first_name, last_name),
        user_roles!left(roles!inner(code))
      `)
      .limit(200);

    const userList = (allUsers || []).map((u: any) => {
      const profile = Array.isArray(u.user_profiles) ? u.user_profiles[0] : u.user_profiles;
      let displayName = profile?.display_name || '';
      if (!displayName && (profile?.first_name || profile?.last_name)) {
        displayName = [profile.first_name, profile.last_name].filter(Boolean).join(' ');
      }

      const userRolesVal = u.user_roles;
      const jRole = Array.isArray(userRolesVal) ? userRolesVal[0]?.roles : userRolesVal?.roles;
      const roleStr = (jRole as any)?.code || 'student';

      return {
        id: u.id,
        full_name: displayName,
        email: u.email,
        phone: u.phone || null,
        unique_id: u.id.slice(0, 8).toUpperCase(),
        role: roleStr,
      };
    });

    return NextResponse.json({ subscribers: subscribersList, systemUsers: userList });
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      code: 'SUBSCRIBERS_FETCH_FAILED',
      error: err.message,
    }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await CouponService.isAdmin(user.id))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const db = createAdminClient();
  try {
    const body = await req.json();
    const { userIds, planId, durationType, replacePlan, notifyEmail, notifyDash, invoice } = body;

    if (!Array.isArray(userIds) || userIds.length === 0 || !planId || !durationType) {
      return NextResponse.json({ error: 'Missing required assignment fields.' }, { status: 400 });
    }

    const { data: plan } = await db
      .from('subscription_plans')
      .select('*')
      .eq('id', planId)
      .single();

    if (!plan) {
      return NextResponse.json({ error: 'Selected subscription plan not found.' }, { status: 404 });
    }

    const { data: duration } = await db
      .from('subscription_plan_durations')
      .select('*')
      .eq('plan_id', planId)
      .eq('duration_type', durationType)
      .maybeSingle();

    if (!duration) {
      return NextResponse.json({ error: 'Invalid plan duration type selected.' }, { status: 404 });
    }

    const now = new Date();
    const startsAt = now;
    let endsAt: Date | null = null;

    // Calculate duration_days from duration_type (not from plan.duration_days which is a legacy field)
    const durationDaysMap: Record<string, number> = {
      '1m': 30, '3m': 90, '6m': 183, '12m': 365, 'lifetime': 0
    };
    const durationDays = durationDaysMap[durationType.toLowerCase()] || 30;

    if (durationType.toLowerCase() !== 'lifetime') {
      endsAt = new Date(startsAt.getTime() + durationDays * 24 * 60 * 60 * 1000);
    }

    const sysSettings = await SubscriptionService.getSettings();
    const invoicePrefix = sysSettings.invoice_prefix || 'PRFX';

    for (const targetUserId of userIds) {
      if (replacePlan) {
        await db
          .from('user_subscriptions')
          .update({ status: 'expired', updated_at: now.toISOString() })
          .eq('user_id', targetUserId)
          .eq('status', 'active');
      }

      const { data: newSub, error: subErr } = await db
        .from('user_subscriptions')
        .insert({
          user_id: targetUserId,
          plan_id: planId,
          status: 'active',
          starts_at: startsAt.toISOString(),
          ends_at: endsAt ? endsAt.toISOString() : null,
          auto_renew: false,
          duration_type: durationType,
          price: Number(duration.discount_price),
          payment_status: 'paid',
          plan_duration_id: duration.id
        })
        .select()
        .single();

      if (subErr || !newSub) throw new Error('Subscription activation failed: ' + subErr?.message);

      const { data: pRecord } = await db
        .from('payments')
        .insert({
          user_id: targetUserId,
          subscription_id: newSub.id,
          gateway: 'manual',
          gateway_order_id: `manual_ord_${Date.now()}_${targetUserId.slice(0, 8)}`,
          gateway_payment_id: `manual_pay_${Date.now()}_${targetUserId.slice(0, 8)}`,
          amount: Number(duration.discount_price),
          currency: 'INR',
          status: 'paid',
          paid_at: now.toISOString()
        })
        .select()
        .single();

      if (invoice && pRecord) {
        const gstPercent = Number(sysSettings.gst || 18);
        const amountPaid = Number(duration.discount_price);
        const base = amountPaid / (1 + gstPercent / 100);
        const gst = amountPaid - base;

        const { count } = await db
          .from('billing_invoices')
          .select('id', { count: 'exact', head: true });

        const serialNum = (count || 0) + 1;
        const invoiceId = `${invoicePrefix}-${now.getFullYear()}-${String(serialNum).padStart(6, '0')}`;

        await db.from('billing_invoices').insert({
          invoice_id: invoiceId,
          user_id: targetUserId,
          subscription_id: newSub.id,
          payment_id: pRecord.id,
          plan_name: plan.name,
          amount: amountPaid,
          gst: Number(gst.toFixed(2)),
          discount: Number(duration.original_price - duration.discount_price),
          final_amount: amountPaid,
          status: 'paid',
          invoice_date: now.toISOString()
        });
      }

      await db.from('subscription_audit_logs').insert({
        user_id: targetUserId,
        admin_user_id: user.id,
        subscription_id: newSub.id,
        action: 'manual_assign',
        new_state: { status: 'active', plan: plan.name, duration: durationType },
        details: `Plan manually assigned by Admin (${user.id}). Replace: ${replacePlan}. Plan: ${plan.name} (${durationType}).`
      });
    }

    return NextResponse.json({ success: true, count: userIds.length });
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      code: 'MANUAL_ASSIGN_FAILED',
      error: err.message,
    }, { status: 500 });
  }
}
