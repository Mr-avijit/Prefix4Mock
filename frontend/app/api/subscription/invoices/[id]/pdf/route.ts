// app/api/subscription/invoices/[id]/pdf/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // 1. Fetch user's role
    const { data: rolesData } = await supabase
      .from('user_roles')
      .select('roles(code)')
      .eq('user_id', user.id)
      .maybeSingle();

    const userRole = (rolesData as any)?.roles?.code || 'student';
    const isAdmin = userRole.toLowerCase() === 'admin';

    // 2. Fetch system settings
    const adminClient = createAdminClient();
    const { data: settingsRows } = await adminClient
      .from('system_settings')
      .select('key, value');

    const settings: Record<string, any> = {
      invoice_prefix: 'PRFX',
      gstin: '—',
      support_email: 'support@prefix4mock.com',
      support_phone: '+91 98765 43210',
      business_address: 'Kolkata, West Bengal, India'
    };

    if (settingsRows) {
      settingsRows.forEach(item => {
        settings[item.key] = item.value;
      });
    }

    // 3. Fetch Invoice from DB by UUID or by invoice_id string safely
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const isUuid = uuidRegex.test(id);

    let query = adminClient.from('billing_invoices').select(`
      *,
      user:users(email, phone),
      payment:payments(gateway, gateway_payment_id, gateway_order_id, payment_method, amount),
      subscription:user_subscriptions(duration_type, starts_at, ends_at, auto_renew)
    `);

    if (isUuid) {
      query = query.eq('id', id);
    } else {
      query = query.eq('invoice_id', id);
    }

    const { data: invoice, error: invErr } = await query.maybeSingle();

    console.info('[INVOICE-PDF] Diagnostic Log:', {
      invoiceReference: id,
      authenticatedUserId: user.id,
      invoiceFound: !!invoice,
      ownershipMatched: invoice ? invoice.user_id === user.id : null,
      invoiceNumber: invoice?.invoice_id || null,
      databaseError: invErr?.message || null,
      isUuid
    });

    if (invErr || !invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    // 4. Security Check: Enforce user isolation RLS block (only owner or admin can view)
    if (invoice.user_id !== user.id && !isAdmin) {
      return NextResponse.json({ error: 'Forbidden. Access denied.' }, { status: 403 });
    }

    // Fetch user profile name safely (since full_name is stored in user_profiles, not users)
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('first_name, last_name')
      .eq('user_id', invoice.user_id)
      .maybeSingle();

    const fullName = profile ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() : 'Valued Student';
    const displayRole = userRole.toLowerCase() === 'student' ? 'Student' : (userRole.toLowerCase() === 'aspirant' ? 'Aspirant' : 'Admin');
    const userPhone = invoice.user?.phone || '—';

    // 5. Compile Dynamic PDF Invoice via pdf-lib
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([600, 800]);

    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

    // Header branding title
    page.drawText('PREFIX 4 MOCK', { x: 50, y: 740, size: 22, font: fontBold, color: rgb(0.31, 0.27, 0.9) });
    page.drawText('TAX INVOICE', { x: 440, y: 740, size: 16, font: fontBold, color: rgb(0.2, 0.2, 0.2) });

    // Draw header divider line
    page.drawLine({
      start: { x: 50, y: 725 },
      end: { x: 550, y: 725 },
      thickness: 1,
      color: rgb(0.8, 0.8, 0.8),
    });

    // Company Brand Details (Left Column)
    let yOffset = 705;
    page.drawText('PREFIX 4 MOCK PRIVATE LIMITED', { x: 50, y: yOffset, size: 9, font: fontBold, color: rgb(0.2, 0.2, 0.2) });
    yOffset -= 13;
    page.drawText(`Address: ${settings.business_address}`, { x: 50, y: yOffset, size: 8, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
    yOffset -= 11;
    page.drawText(`Email: ${settings.support_email}`, { x: 50, y: yOffset, size: 8, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
    yOffset -= 11;
    page.drawText(`GSTIN: ${settings.gstin}`, { x: 50, y: yOffset, size: 8, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });

    // Invoice Metadata Details (Right Column)
    yOffset = 705;
    const invoiceDateStr = new Date(invoice.invoice_date).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    page.drawText('Invoice Details:', { x: 380, y: yOffset, size: 9, font: fontBold, color: rgb(0.2, 0.2, 0.2) });
    yOffset -= 13;
    page.drawText(`Invoice No: ${invoice.invoice_id}`, { x: 380, y: yOffset, size: 8, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
    yOffset -= 11;
    page.drawText(`Date: ${invoiceDateStr}`, { x: 380, y: yOffset, size: 8, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
    yOffset -= 11;
    page.drawText('Status: PAID', { x: 380, y: yOffset, size: 8, font: fontBold, color: rgb(0.1, 0.6, 0.2) });

    // Draw Section Divider
    page.drawLine({
      start: { x: 50, y: 645 },
      end: { x: 550, y: 645 },
      thickness: 0.5,
      color: rgb(0.85, 0.85, 0.85),
    });

    // Billed To User Section
    yOffset = 625;
    page.drawText('Billed To:', { x: 50, y: yOffset, size: 10, font: fontBold, color: rgb(0.3, 0.3, 0.3) });
    yOffset -= 15;
    page.drawText(fullName, { x: 50, y: yOffset, size: 11, font: fontBold });
    yOffset -= 12;
    page.drawText(`Role: ${displayRole}`, { x: 50, y: yOffset, size: 8, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
    yOffset -= 11;
    page.drawText(`Email: ${invoice.user?.email || '—'}`, { x: 50, y: yOffset, size: 8, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
    yOffset -= 11;
    page.drawText(`Phone: ${userPhone}`, { x: 50, y: yOffset, size: 8, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });

    // Table Header Shaded Box
    page.drawRectangle({
      x: 50,
      y: 520,
      width: 500,
      height: 22,
      color: rgb(0.96, 0.96, 0.98),
    });

    // Table Headers
    page.drawText('Plan Description', { x: 60, y: 527, size: 9, font: fontBold, color: rgb(0.2, 0.2, 0.2) });
    page.drawText('Duration', { x: 250, y: 527, size: 9, font: fontBold, color: rgb(0.2, 0.2, 0.2) });
    page.drawText('Billing Period', { x: 330, y: 527, size: 9, font: fontBold, color: rgb(0.2, 0.2, 0.2) });
    page.drawText('Total Paid (INR)', { x: 460, y: 527, size: 9, font: fontBold, color: rgb(0.2, 0.2, 0.2) });

    // Get Subscription Period details
    const sub = invoice.subscription;
    const durationType = sub?.duration_type?.toUpperCase() === 'LIFETIME' ? 'Lifetime' : `${(sub?.duration_type || '').replace('m', '')} Month(s)`;
    const periodStart = sub?.starts_at ? new Date(sub.starts_at).toLocaleDateString('en-IN') : '—';
    const isLifetime = sub?.duration_type?.toLowerCase() === 'lifetime';
    const periodEnd = isLifetime ? 'Lifetime Access' : (sub?.ends_at ? new Date(sub.ends_at).toLocaleDateString('en-IN') : '—');
    const periodStr = `${periodStart} to ${periodEnd}`;
    const autoRenewStr = sub?.auto_renew ? 'Enabled' : 'Disabled';

    // Item Row Values
    yOffset = 495;
    page.drawText(invoice.plan_name, { x: 60, y: yOffset, size: 9, font: fontRegular });
    page.drawText(durationType, { x: 250, y: yOffset, size: 9, font: fontRegular });
    page.drawText(periodStr, { x: 330, y: yOffset, size: 8, font: fontRegular, color: rgb(0.3, 0.3, 0.3) });
    page.drawText(`Rs. ${Number(invoice.final_amount).toFixed(2)}`, { x: 460, y: yOffset, size: 9, font: fontBold });

    // Table Underline
    page.drawLine({
      start: { x: 50, y: 475 },
      end: { x: 550, y: 475 },
      thickness: 0.5,
      color: rgb(0.85, 0.85, 0.85),
    });

    // Price Calculations (Tax Breakdowns)
    const finalVal = Number(invoice.final_amount || 0.00);
    const gstVal = Number(invoice.gst || 0.00);
    const baseVal = Number(invoice.amount || 0.00) - gstVal;
    const discountVal = Number(invoice.discount || 0.00);

    yOffset = 445;
    page.drawText('Subtotal (Pre-tax Base):', { x: 320, y: yOffset, size: 9, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
    page.drawText(`Rs. ${baseVal.toFixed(2)}`, { x: 480, y: yOffset, size: 9, font: fontRegular });

    yOffset -= 18;
    page.drawText('Taxable GST (18% inclusive):', { x: 320, y: yOffset, size: 9, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
    page.drawText(`Rs. ${gstVal.toFixed(2)}`, { x: 480, y: yOffset, size: 9, font: fontRegular });

    yOffset -= 18;
    const couponName = invoice.coupon_code || 'Not Applied';
    page.drawText(`Coupon Applied (${couponName}):`, { x: 320, y: yOffset, size: 9, font: fontRegular, color: discountVal > 0 ? rgb(0.8, 0.2, 0.2) : rgb(0.4, 0.4, 0.4) });
    page.drawText(discountVal > 0 ? `-Rs. ${discountVal.toFixed(2)}` : 'Rs. 0.00', { x: 480, y: yOffset, size: 9, font: fontRegular, color: discountVal > 0 ? rgb(0.8, 0.2, 0.2) : rgb(0.4, 0.4, 0.4) });

    // Highlight Shaded Total Box
    yOffset -= 25;
    page.drawRectangle({
      x: 310,
      y: yOffset - 5,
      width: 240,
      height: 22,
      color: rgb(0.95, 0.98, 0.95),
    });
    page.drawText('Net Amount Charged:', { x: 320, y: yOffset, size: 9, font: fontBold, color: rgb(0.1, 0.4, 0.1) });
    page.drawText(`Rs. ${finalVal.toFixed(2)}`, { x: 480, y: yOffset, size: 9, font: fontBold, color: rgb(0.1, 0.4, 0.1) });

    // Payment Reference Block
    yOffset = 310;
    page.drawText('Transaction Receipt Details:', { x: 50, y: yOffset, size: 10, font: fontBold, color: rgb(0.3, 0.3, 0.3) });

    yOffset -= 15;
    page.drawText(`Payment Gateway: ${invoice.payment?.gateway?.toUpperCase() || 'RAZORPAY'}`, { x: 50, y: yOffset, size: 8, font: fontRegular });
    page.drawText(`Auto Renewal: ${autoRenewStr}`, { x: 320, y: yOffset, size: 8, font: fontRegular });

    yOffset -= 11;
    const dbMethod = invoice.payment?.payment_method || null;
    const displayMethod = dbMethod ? (dbMethod.toUpperCase() === 'UPI' ? 'UPI' : dbMethod.charAt(0).toUpperCase() + dbMethod.slice(1)) : 'Not available';
    page.drawText(`Payment Method: ${displayMethod}`, { x: 50, y: yOffset, size: 8, font: fontRegular });

    yOffset -= 11;
    page.drawText(`Razorpay Payment ID: ${invoice.payment?.gateway_payment_id || '—'}`, { x: 50, y: yOffset, size: 8, font: fontRegular });

    yOffset -= 11;
    page.drawText(`Razorpay Order ID: ${invoice.payment?.gateway_order_id || '—'}`, { x: 50, y: yOffset, size: 8, font: fontRegular });

    // Draw Footer Divider
    page.drawLine({
      start: { x: 50, y: 150 },
      end: { x: 550, y: 150 },
      thickness: 0.5,
      color: rgb(0.8, 0.8, 0.8),
    });

    // Monochrome Footer details
    page.drawText('Thank you for choosing PREFIX 4 MOCK.', {
      x: 50,
      y: 130,
      size: 8,
      font: fontBold,
      color: rgb(0.5, 0.5, 0.5)
    });
    
    page.drawText('This is a computer-generated invoice and does not require a physical signature.', {
      x: 50,
      y: 118,
      size: 7,
      font: fontRegular,
      color: rgb(0.5, 0.5, 0.5)
    });

    page.drawText(`Billing Support: ${settings.support_email} | Contact: ${settings.support_phone}`, {
      x: 50,
      y: 106,
      size: 7,
      font: fontRegular,
      color: rgb(0.5, 0.5, 0.5)
    });

    const generatedTime = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    page.drawText(`Invoice Ref: ${invoice.invoice_id} | Generated: ${generatedTime}`, {
      x: 50,
      y: 94,
      size: 7,
      font: fontRegular,
      color: rgb(0.5, 0.5, 0.5)
    });

    page.drawText(`© ${new Date().getFullYear()} PREFIX 4 MOCK. All rights reserved.`, {
      x: 50,
      y: 82,
      size: 7,
      font: fontRegular,
      color: rgb(0.5, 0.5, 0.5)
    });

    const pdfBytes = await pdfDoc.save();

    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="Invoice-${invoice.invoice_id}.pdf"`,
        'Cache-Control': 'private, max-age=3600'
      }
    });

  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
