const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');

// Load environment variables
const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const envConfig = dotenv.parse(fs.readFileSync(envPath));
  for (const k in envConfig) {
    process.env[k] = envConfig[k];
  }
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const supabaseSecret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

const adminClient = createClient(supabaseUrl, supabaseSecret, {
  auth: { persistSession: false }
});

const match = supabaseUrl.match(/https:\/\/([a-z0-9]+)\.supabase/i);
const projectRef = match ? match[1] : '';

async function getCookiesForUser(email) {
  const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
    type: 'magiclink',
    email
  });
  if (linkErr) throw linkErr;

  const otpCode = linkData.properties.email_otp;
  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false }
  });
  
  const { data: sessionData, error: verifyErr } = await client.auth.verifyOtp({
    email,
    token: otpCode,
    type: 'email'
  });
  if (verifyErr) throw verifyErr;

  const session = sessionData.session;
  const cookieName = `sb-${projectRef}-auth-token`;
  const cookieValue = encodeURIComponent(JSON.stringify(session));
  return `${cookieName}=${cookieValue}`;
}

async function runTests() {
  console.log('====================================================================');
  console.log('PREFIX4MOCK-NEW PRODUCTION HARDENING VERIFICATION TEST RUNNER');
  console.log('====================================================================\n');

  let passedTests = 0;
  let totalTests = 10;

  let studentCookie = '';
  let aspirantCookie = '';
  const studentEmail = 'rahul.coreai@gmail.com';
  const aspirantEmail = 'rahulkarmakar5912@gmail.com';

  try {
    console.log('Logging in student & aspirant users to fetch session cookies...');
    studentCookie = await getCookiesForUser(studentEmail);
    aspirantCookie = await getCookiesForUser(aspirantEmail);
    console.log('Logged in successfully.\n');
  } catch (err) {
    console.error('Authentication pre-requisites failed:', err.message);
    process.exit(1);
  }

  // --- TEST 1: Valid Razorpay webhook signature + x-razorpay-event-id ---
  console.log('--------------------------------------------------');
  console.log('TEST 1: Valid Razorpay webhook signature + x-razorpay-event-id');
  try {
    const eventId = `evt_test_${crypto.randomBytes(8).toString('hex')}`;
    const payload = {
      event: 'payment.failed', // Use payment.failed so it doesn't try to activate sub records unless we want it to, or order.paid
      created_at: Math.floor(Date.now() / 1000)
    };
    const bodyStr = JSON.stringify(payload);
    const signature = crypto.createHmac('sha256', webhookSecret).update(bodyStr).digest('hex');

    const res = await fetch('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      headers: {
        'x-razorpay-signature': signature,
        'x-razorpay-event-id': eventId,
        'Content-Type': 'application/json'
      },
      body: bodyStr
    });

    const json = await res.json();
    console.log(`Status: ${res.status} | Response:`, json);
    if (res.status === 200 && json.received === true && json.eventId === eventId) {
      console.log('▶ TEST 1 PASS');
      passedTests++;
    } else {
      console.log('▶ TEST 1 FAIL');
    }
  } catch (err) {
    console.log('▶ TEST 1 FAIL:', err.message);
  }

  // --- TEST 2: Same webhook event ID twice ---
  console.log('\n--------------------------------------------------');
  console.log('TEST 2: Same webhook event ID twice');
  try {
    const eventId = `evt_test_${crypto.randomBytes(8).toString('hex')}`;
    const payload = {
      event: 'payment.failed',
      created_at: Math.floor(Date.now() / 1000)
    };
    const bodyStr = JSON.stringify(payload);
    const signature = crypto.createHmac('sha256', webhookSecret).update(bodyStr).digest('hex');

    // First delivery
    const res1 = await fetch('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      headers: {
        'x-razorpay-signature': signature,
        'x-razorpay-event-id': eventId,
        'Content-Type': 'application/json'
      },
      body: bodyStr
    });

    // Wait briefly for persistence to complete
    await new Promise(r => setTimeout(r, 1000));

    // Duplicate delivery
    const res2 = await fetch('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      headers: {
        'x-razorpay-signature': signature,
        'x-razorpay-event-id': eventId,
        'Content-Type': 'application/json'
      },
      body: bodyStr
    });

    const json1 = await res1.json();
    const json2 = await res2.json();
    console.log(`First Delivery Status: ${res1.status} | Dup Delivery Status: ${res2.status}`);
    console.log(`Dup Response:`, json2);

    if (res1.status === 200 && res2.status === 200 && json2.duplicated === true) {
      console.log('▶ TEST 2 PASS');
      passedTests++;
    } else {
      console.log('▶ TEST 2 FAIL');
    }
  } catch (err) {
    console.log('▶ TEST 2 FAIL:', err.message);
  }

  // --- TEST 3: Webhook without event_id in JSON but with x-razorpay-event-id header ---
  console.log('\n--------------------------------------------------');
  console.log('TEST 3: Webhook without event_id in JSON but with x-razorpay-event-id header');
  try {
    const eventId = `evt_test_${crypto.randomBytes(8).toString('hex')}`;
    const payload = {
      event: 'payment.failed',
      created_at: Math.floor(Date.now() / 1000)
      // JSON lacks event_id
    };
    const bodyStr = JSON.stringify(payload);
    const signature = crypto.createHmac('sha256', webhookSecret).update(bodyStr).digest('hex');

    const res = await fetch('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      headers: {
        'x-razorpay-signature': signature,
        'x-razorpay-event-id': eventId,
        'Content-Type': 'application/json'
      },
      body: bodyStr
    });

    const json = await res.json();
    console.log(`Status: ${res.status} | Response:`, json);
    if (res.status === 200 && json.received === true && json.eventId === eventId) {
      console.log('▶ TEST 3 PASS');
      passedTests++;
    } else {
      console.log('▶ TEST 3 FAIL');
    }
  } catch (err) {
    console.log('▶ TEST 3 FAIL:', err.message);
  }

  // --- TEST 4: Invalid webhook signature ---
  console.log('\n--------------------------------------------------');
  console.log('TEST 4: Invalid webhook signature');
  try {
    const eventId = `evt_test_${crypto.randomBytes(8).toString('hex')}`;
    const payload = {
      event: 'payment.failed',
      created_at: Math.floor(Date.now() / 1000)
    };
    const bodyStr = JSON.stringify(payload);
    const invalidSignature = 'invalid_sig_dummy_123';

    const res = await fetch('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      headers: {
        'x-razorpay-signature': invalidSignature,
        'x-razorpay-event-id': eventId,
        'Content-Type': 'application/json'
      },
      body: bodyStr
    });

    const json = await res.json();
    console.log(`Status: ${res.status} | Response:`, json);
    if (res.status === 400 && json.error.toLowerCase().includes('signature')) {
      console.log('▶ TEST 4 PASS');
      passedTests++;
    } else {
      console.log('▶ TEST 4 FAIL');
    }
  } catch (err) {
    console.log('▶ TEST 4 FAIL:', err.message);
  }

  // Seed user invoice for testing PDF downloads
  let testInvoiceId = `PRFX-TEST-${Date.now()}`;
  let studentUserId = 'f11e2df4-ea8a-4d24-aa72-37eb3a5b682f';
  let invoiceUuid = null;
  let seededPaymentId = null;

  try {
    // Insert temporary payment record
    const { data: tempPay, error: paySeedErr } = await adminClient.from('payments').insert({
      user_id: studentUserId,
      gateway: 'razorpay',
      amount: 99.00,
      currency: 'INR',
      status: 'paid'
    }).select().single();

    if (paySeedErr) throw paySeedErr;
    seededPaymentId = tempPay.id;

    const { data: inv, error: invSeedErr } = await adminClient.from('billing_invoices').insert({
      invoice_id: testInvoiceId,
      user_id: studentUserId,
      payment_id: seededPaymentId,
      plan_name: 'Premium Hardening Test Pack',
      amount: 99.00,
      gst: 18.00,
      discount: 0.00,
      final_amount: 99.00,
      status: 'paid',
      invoice_date: new Date().toISOString()
    }).select().single();

    if (invSeedErr) throw invSeedErr;
    invoiceUuid = inv.id;
    console.log(`\nSeeded test invoice serial: ${testInvoiceId} (UUID: ${invoiceUuid})`);

  } catch (err) {
    console.error('Failed to seed test invoice:', err.message);
    process.exit(1);
  }

  // --- TEST 5: Invoice exists + correct owner ---
  console.log('\n--------------------------------------------------');
  console.log('TEST 5: Invoice exists + correct owner');
  try {
    // Student requests their own invoice PDF using serial ID
    const res1 = await fetch(`http://localhost:3000/api/subscription/invoices/${testInvoiceId}/pdf`, {
      headers: { 'Cookie': studentCookie }
    });

    // Student requests their own invoice PDF using UUID
    const res2 = await fetch(`http://localhost:3000/api/subscription/invoices/${invoiceUuid}/pdf`, {
      headers: { 'Cookie': studentCookie }
    });

    console.log(`Serial lookup Status: ${res1.status} | Content-Type: ${res1.headers.get('content-type')}`);
    console.log(`UUID lookup Status: ${res2.status} | Content-Type: ${res2.headers.get('content-type')}`);

    if (res1.status === 200 && res2.status === 200 && res1.headers.get('content-type') === 'application/pdf') {
      console.log('▶ TEST 5 PASS');
      passedTests++;
    } else {
      console.log('▶ TEST 5 FAIL');
    }
  } catch (err) {
    console.log('▶ TEST 5 FAIL:', err.message);
  }

  // --- TEST 6: Invoice does not exist ---
  console.log('\n--------------------------------------------------');
  console.log('TEST 6: Invoice does not exist');
  try {
    const res = await fetch(`http://localhost:3000/api/subscription/invoices/PRFX-NON-EXISTENT/pdf`, {
      headers: { 'Cookie': studentCookie }
    });

    console.log(`Status: ${res.status}`);
    if (res.status === 404) {
      console.log('▶ TEST 6 PASS');
      passedTests++;
    } else {
      console.log('▶ TEST 6 FAIL');
    }
  } catch (err) {
    console.log('▶ TEST 6 FAIL:', err.message);
  }

  // --- TEST 7: Invoice belongs to another user ---
  console.log('\n--------------------------------------------------');
  console.log('TEST 7: Invoice belongs to another user');
  try {
    // Aspirant requests Student's invoice PDF
    const res = await fetch(`http://localhost:3000/api/subscription/invoices/${testInvoiceId}/pdf`, {
      headers: { 'Cookie': aspirantCookie }
    });

    console.log(`Status: ${res.status}`);
    if (res.status === 403) {
      console.log('▶ TEST 7 PASS');
      passedTests++;
    } else {
      console.log('▶ TEST 7 FAIL');
    }
  } catch (err) {
    console.log('▶ TEST 7 FAIL:', err.message);
  }

  // Clean up seeded invoice and payment
  try {
    await adminClient.from('billing_invoices').delete().eq('invoice_id', testInvoiceId);
    if (seededPaymentId) {
      await adminClient.from('payments').delete().eq('id', seededPaymentId);
    }
    console.log(`\nCleaned up test invoice serial: ${testInvoiceId} and payment ID: ${seededPaymentId}`);
  } catch (err) {
    console.error('Failed to cleanup test invoice/payment:', err.message);
  }

  // --- TEST 8: Real Razorpay payment remains in transaction history ---
  console.log('\n--------------------------------------------------');
  console.log('TEST 8: Real Razorpay payment remains in transaction history');
  try {
    const { data: pay } = await adminClient
      .from('payments')
      .select('*')
      .eq('gateway_payment_id', 'pay_TSuhHi9FSvEJ4s')
      .maybeSingle();

    console.log('Real payment record found:', !!pay);
    if (pay && pay.gateway === 'razorpay') {
      console.log(`Gateway: ${pay.gateway} | Status: ${pay.status} | Amount: ₹${pay.amount}`);
      console.log('▶ TEST 8 PASS');
      passedTests++;
    } else {
      console.log('▶ TEST 8 FAIL');
    }
  } catch (err) {
    console.log('▶ TEST 8 FAIL:', err.message);
  }

  // --- TEST 9: The six suspicious Stripe UUID transaction records are removed ---
  console.log('\n--------------------------------------------------');
  console.log('TEST 9: The six suspicious Stripe UUID transaction records are removed');
  try {
    const suspiciousIds = [
      '00000000-0000-0000-0000-200000000203',
      '00000000-0000-0000-0000-200000000109',
      '00000000-0000-0000-0000-200000000107',
      '00000000-0000-0000-0000-200000000105',
      '00000000-0000-0000-0000-200000000103',
      '00000000-0000-0000-0000-200000000101'
    ];
    const { data: rows } = await adminClient
      .from('payments')
      .select('id')
      .in('id', suspiciousIds);

    console.log('Matching Stripe records found in DB:', rows.length);
    if (rows.length === 0) {
      console.log('▶ TEST 9 PASS');
      passedTests++;
    } else {
      console.log('▶ TEST 9 FAIL');
    }
  } catch (err) {
    console.log('▶ TEST 9 FAIL:', err.message);
  }

  // --- TEST 10: No demo transactions are rendered after database cleanup ---
  console.log('\n--------------------------------------------------');
  console.log('TEST 10: No demo transactions are rendered after database cleanup');
  try {
    const res = await fetch('http://localhost:3000/api/subscription/details', {
      headers: { 'Cookie': studentCookie }
    });
    const json = await res.json();
    const stripePayments = (json.payments || []).filter(p => p.gateway.toLowerCase() === 'stripe');

    console.log('Stripe payments returned to client:', stripePayments.length);
    if (stripePayments.length === 0) {
      console.log('▶ TEST 10 PASS');
      passedTests++;
    } else {
      console.log('▶ TEST 10 FAIL');
    }
  } catch (err) {
    console.log('▶ TEST 10 FAIL:', err.message);
  }

  console.log('\n====================================================================');
  console.log(`VERIFICATION SUMMARY: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log('====================================================================\n');
  
  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runTests();
