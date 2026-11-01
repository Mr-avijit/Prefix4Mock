// app/api/admin/subscription/billing/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';
import { getRazorpayClient } from '@/lib/razorpay/client';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await CouponService.isAdmin(user.id))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const db = createAdminClient();
  try {
    const { data: invoices, error: invErr } = await db
      .from('billing_invoices')
      .select('*')
      .order('invoice_date', { ascending: false });

    if (invErr) throw invErr;

    const userIds = Array.from(new Set((invoices || []).map(i => i.user_id)));
    let userProfiles: Record<string, any> = {};

    if (userIds.length > 0) {
      const { data: profiles } = await db
        .from('users')
        .select('id, full_name, email')
        .in('id', userIds);

      (profiles || []).forEach(p => {
        userProfiles[p.id] = {
          full_name: p.full_name,
          email: p.email
        };
      });
    }

    const formattedInvoices = (invoices || []).map(inv => {
      const u = userProfiles[inv.user_id] || { full_name: 'Unknown User', email: 'unknown@user.com' };
      return {
        id: inv.id,
        invoice_id: inv.invoice_id,
        full_name: u.full_name,
        email: u.email,
        plan_name: inv.plan_name,
        amount: Number(inv.amount),
        gst: Number(inv.gst),
        discount: Number(inv.discount),
        status: inv.status,
        invoice_date: inv.invoice_date
      };
    });

    return NextResponse.json(formattedInvoices);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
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
    const { invoiceId, reason } = body;

    if (!invoiceId) {
      return NextResponse.json({ error: 'Invoice ID is required for initiating refunds.' }, { status: 400 });
    }

    // Fetch invoice details
    const { data: invoice } = await db
      .from('billing_invoices')
      .select('*, payments(*)')
      .eq('invoice_id', invoiceId)
      .maybeSingle() as any;

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 });
    }

    if (invoice.status === 'refunded') {
      return NextResponse.json({ error: 'This invoice has already been fully refunded.' }, { status: 400 });
    }

    const pRecord = invoice.payments;
    if (!pRecord) {
      return NextResponse.json({ error: 'Associated payment record is missing.' }, { status: 400 });
    }

    // 1. Process Razorpay Refund if applicable
    if (pRecord.gateway === 'razorpay' && pRecord.gateway_payment_id) {
      const razorpay = getRazorpayClient();
      const idempotencyKey = `ref_${invoiceId}_${Date.now()}`;
      try {
        const refObj = await (razorpay.payments.refund(pRecord.gateway_payment_id, {
          amount: Math.round(Number(invoice.final_amount) * 100), // paise
          notes: {
            reason: reason || 'Admin refund request'
          }
        }) as any);

        // Log Refund in database
        await db
          .from('payment_refunds')
          .insert({
            payment_id: pRecord.id,
            razorpay_payment_id: pRecord.gateway_payment_id,
            razorpay_refund_id: refObj.id,
            amount: Number(invoice.final_amount),
            status: 'processed',
            idempotency_key: idempotencyKey,
            reason: reason || 'Admin initiated refund',
            created_by: user.id
          });

      } catch (err: any) {
        return NextResponse.json({ error: 'Razorpay Refund failed: ' + err.message }, { status: 500 });
      }
    } else {
      // Manual/Bypass payments refund
      await db
        .from('payment_refunds')
        .insert({
          payment_id: pRecord.id,
          razorpay_payment_id: 'manual_bypass',
          razorpay_refund_id: `manual_ref_${Date.now()}`,
          amount: Number(invoice.final_amount),
          status: 'processed',
          idempotency_key: `ref_manual_${invoiceId}_${Date.now()}`,
          reason: reason || 'Manual refund bypass',
          created_by: user.id
        });
    }

    // 2. Update Invoice, Payment, and Subscription statuses in DB
    await db
      .from('billing_invoices')
      .update({ status: 'refunded', updated_at: new Date().toISOString() })
      .eq('id', invoice.id);

    await db
      .from('payments')
      .update({ status: 'refunded', updated_at: new Date().toISOString() })
      .eq('id', pRecord.id);

    if (invoice.subscription_id) {
      await db
        .from('user_subscriptions')
        .update({
          status: 'cancelled',
          cancelled_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', invoice.subscription_id);
    }

    // Audit log
    await db.from('subscription_audit_logs').insert({
      user_id: invoice.user_id,
      subscription_id: invoice.subscription_id,
      action: 'admin_refund',
      details: `Invoice ${invoiceId} fully refunded. Initiated by Admin ${user.id}.`
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
