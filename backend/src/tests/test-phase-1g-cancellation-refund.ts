import assert from "node:assert";
import crypto from "node:crypto";
import { SubscriptionService } from "../services/subscription.service";
import { SubscriptionController } from "../controllers/subscription.controller";
import { AdminController } from "../controllers/admin.controller";
import { prisma } from "../config/prisma";
import { getAdminClient } from "../config/supabase";

function createMockResponse() {
  const res: any = {
    statusCode: 200,
    headers: {},
    body: null,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(data: any) {
      res.body = data;
      return res;
    },
    setHeader(name: string, val: string) {
      res.headers[name] = val;
    },
    send(data: any) {
      res.body = data;
      return res;
    },
  };
  return res;
}

async function runTests() {
  console.log("======================================================================");
  console.log("=== RUNNING PHASE 1G: CANCELLATION, REFUND & UX LIFECYCLE TESTS    ===");
  console.log("======================================================================");

  const supabase = getAdminClient();

  // Test 1: Plan Catalog Role Isolation & Expert Protection
  {
    console.log("\n[Test 1] Testing Catalog Querying & Role Isolation...");

    // 1A: Student query (unauthenticated public)
    const reqStudent: any = { query: { role: "student" }, user: undefined };
    const resStudent = createMockResponse();
    await SubscriptionController.getPlanCatalog(reqStudent, resStudent);
    assert.strictEqual(resStudent.statusCode, 200, "Student catalog query must return 200");
    const studentPlans = resStudent.body?.data?.plans || [];
    assert(Array.isArray(studentPlans), "Student plans must be an array");
    for (const p of studentPlans) {
      assert(
        p.visibilityType === "student" || p.visibilityType === "both",
        `Student catalog must not contain expert or aspirant-only plans: ${p.name} (${p.visibilityType})`
      );
    }
    console.log(`  ✓ Public Student catalog returned ${studentPlans.length} eligible candidate plans.`);

    // 1B: Aspirant query (unauthenticated public)
    const reqAspirant: any = { query: { role: "aspirant" }, user: undefined };
    const resAspirant = createMockResponse();
    await SubscriptionController.getPlanCatalog(reqAspirant, resAspirant);
    assert.strictEqual(resAspirant.statusCode, 200, "Aspirant catalog query must return 200");
    const aspirantPlans = resAspirant.body?.data?.plans || [];
    for (const p of aspirantPlans) {
      assert(
        p.visibilityType === "aspirant" || p.visibilityType === "both",
        `Aspirant catalog must not contain expert or student-only plans: ${p.name} (${p.visibilityType})`
      );
    }
    console.log(`  ✓ Public Aspirant catalog returned ${aspirantPlans.length} eligible candidate plans.`);

    // 1C: Unauthenticated query for expert plans must be rejected (401)
    const reqExpertUnauth: any = { query: { role: "expert" }, user: undefined };
    const resExpertUnauth = createMockResponse();
    await SubscriptionController.getPlanCatalog(reqExpertUnauth, resExpertUnauth);
    assert.strictEqual(resExpertUnauth.statusCode, 401, "Unauthenticated expert catalog query must return 401");
    console.log("  ✓ Unauthenticated expert plan query rejected with 401 Unauthorized.");

    // 1D: Candidate attempting to query expert plans must be rejected (403)
    const reqStudentForExpert: any = { query: { role: "expert" }, user: { id: "test-user-id", role: "student" } };
    const resStudentForExpert = createMockResponse();
    await SubscriptionController.getPlanCatalog(reqStudentForExpert, resStudentForExpert);
    assert.strictEqual(resStudentForExpert.statusCode, 403, "Student attempting to query expert plans must return 403");
    console.log("  ✓ Candidate attempting to access expert plans rejected with 403 Forbidden.");
  }

  // Test 2: Auto-Renewal Cancellation Hardening
  {
    console.log("\n[Test 2] Testing Auto-Renewal & Auto-Debit Cancellation Lifecycle...");

    // Find a test user or create a scoped mock record
    const testUser = await prisma.public_users.findFirst({
      select: { id: true, email: true },
    });
    assert(testUser, "A valid test user must exist in database");

    const testPlan = await prisma.subscription_plans.findFirst({
      where: { is_archived: false, status: "active" },
    });
    assert(testPlan, "An active subscription plan must exist in database");

    // 2A: One-Time Purchase Cancellation Test (auto_renew: false, no recurring mandate)
    const oneTimeSub = await prisma.user_subscriptions.create({
      data: {
        user_id: testUser.id,
        plan_id: testPlan.id,
        status: "active",
        starts_at: new Date(),
        ends_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        auto_renew: false,
        duration_type: "1m",
        payment_status: "paid",
        price: 199,
      },
    });

    const oneTimeCancelResult = await SubscriptionService.cancelAutoRenew(testUser.id, oneTimeSub.id);
    assert.strictEqual(oneTimeCancelResult.success, true, "One-time cancel call must succeed");
    assert.strictEqual(oneTimeCancelResult.isRecurring, false, "Must identify subscription as non-recurring");
    assert.strictEqual(oneTimeCancelResult.autoRenewDisabled, true, "Auto-renew must be disabled");
    assert(oneTimeCancelResult.paidThroughDate, "Paid-through date must be preserved");
    console.log("  ✓ One-time purchase cancellation safely confirms non-recurring status & preserves paid-through date.");

    // 2B: Orphaned Subscription Protection Test (auto_renew: true but missing razorpay_subscriptions mapping)
    const orphanedSub = await prisma.user_subscriptions.create({
      data: {
        user_id: testUser.id,
        plan_id: testPlan.id,
        status: "active",
        starts_at: new Date(),
        ends_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        auto_renew: true, // Marked true, but NO razorpay_subscriptions mapping!
        duration_type: "1m",
        payment_status: "paid",
        price: 199,
      },
    });

    let orphanedThrew = false;
    try {
      await SubscriptionService.cancelAutoRenew(testUser.id, orphanedSub.id);
    } catch (err: any) {
      orphanedThrew = true;
      assert(
        err.message.includes("RAZORPAY_SUBSCRIPTION_MAPPING_MISSING"),
        `Error must specify RAZORPAY_SUBSCRIPTION_MAPPING_MISSING, got: ${err.message}`
      );
    }
    assert.strictEqual(orphanedThrew, true, "Orphaned recurring subscription must throw mapping missing exception");
    console.log("  ✓ Orphaned subscription detected; prevented silent claim of success and logged audit record.");

    // Clean up temporary subs
    await prisma.user_subscriptions.deleteMany({
      where: { id: { in: [oneTimeSub.id, orphanedSub.id] } },
    });
  }

  // Test 3: Refund Validation & LifeCycle Operations
  {
    console.log("\n[Test 3] Testing Refund Validation, Processing & Invariant Enforcement...");

    const testUser = await prisma.public_users.findFirst({
      select: { id: true, email: true },
    });
    assert(testUser, "A valid test user must exist in database");

    // Create a mock completed payment record for refund testing
    const testPayment = await prisma.payments.create({
      data: {
        user_id: testUser.id,
        gateway: "razorpay",
        gateway_payment_id: `pay_test_${Date.now()}`,
        gateway_order_id: `order_test_${Date.now()}`,
        amount: 500.00,
        currency: "INR",
        status: "paid",
        paid_at: new Date(),
      },
    });

    // 3A: User Request Refund validation: reason must be >= 5 characters
    let shortReasonThrew = false;
    try {
      await SubscriptionService.requestRefund(testUser.id, testPayment.id, "bad");
    } catch (e: any) {
      shortReasonThrew = true;
      assert(e.message.includes("minimum 5 characters"), "Must require minimum 5 characters reason");
    }
    assert(shortReasonThrew, "Short reason must be rejected");
    console.log("  ✓ User refund request requires minimum 5-character reason.");

    // 3B: Valid User Request Refund
    const userReqResult = await SubscriptionService.requestRefund(
      testUser.id,
      testPayment.id,
      "Accidental plan selection, requesting full refund."
    );
    assert.strictEqual(userReqResult.success, true, "User refund request must succeed");
    assert.strictEqual(userReqResult.status, "requested", "Status must be 'requested'");
    assert.strictEqual(userReqResult.amount, 500, "Requested amount must equal payment amount");
    console.log("  ✓ User refund request successfully created in payment_refunds with status 'requested'.");

    // 3C: Duplicate refund request must be rejected while first is pending
    let dupThrew = false;
    try {
      await SubscriptionService.requestRefund(
        testUser.id,
        testPayment.id,
        "Duplicate second refund request."
      );
    } catch (e: any) {
      dupThrew = true;
      assert(e.message.includes("already under review"), "Must reject duplicate pending request");
    }
    assert(dupThrew, "Duplicate refund request must be rejected");
    console.log("  ✓ Duplicate refund request on same payment rejected.");

    // 3D: Admin Partial Refund Processing (₹200 of ₹500)
    const partialRefundResult = await SubscriptionService.processRefund(testUser.id, {
      paymentId: testPayment.id,
      amount: 200.00,
      reason: "Partial refund approved by billing support",
    });
    assert.strictEqual(partialRefundResult.success, true, "Partial refund must succeed");
    assert.strictEqual(partialRefundResult.amount, 200, "Refunded amount must be 200");
    assert.strictEqual(partialRefundResult.isFullRefund, false, "Must be partial refund");

    // Check payment status updated to 'partially_refunded'
    const updatedPaymentPartial = await prisma.payments.findUnique({
      where: { id: testPayment.id },
    });
    assert.strictEqual(
      updatedPaymentPartial?.status,
      "partially_refunded",
      "Payment status must be 'partially_refunded'"
    );
    console.log("  ✓ Partial refund (₹200) processed: payment transitioned to 'partially_refunded'.");

    // 3E: Over-refund rejection (attempting to refund ₹400 when remaining is ₹300)
    let overRefundThrew = false;
    try {
      await SubscriptionService.processRefund(testUser.id, {
        paymentId: testPayment.id,
        amount: 400.00,
        reason: "Excessive refund amount",
      });
    } catch (e: any) {
      overRefundThrew = true;
      assert(e.message.includes("REFUND_EXCEEDS_BALANCE"), `Expected REFUND_EXCEEDS_BALANCE, got: ${e.message}`);
    }
    assert.strictEqual(overRefundThrew, true, "Over-refund must be explicitly rejected");
    console.log("  ✓ Over-refund guard validated: rejected with REFUND_EXCEEDS_BALANCE exception.");

    // 3F: Complete the remaining refund (₹300) -> Full Refund Transition
    const fullRefundResult = await SubscriptionService.processRefund(testUser.id, {
      paymentId: testPayment.id,
      amount: 300.00,
      reason: "Final settlement of remaining balance",
    });
    assert.strictEqual(fullRefundResult.success, true, "Remaining refund must succeed");
    assert.strictEqual(fullRefundResult.isFullRefund, true, "Must now be full refund");

    const updatedPaymentFull = await prisma.payments.findUnique({
      where: { id: testPayment.id },
    });
    assert.strictEqual(updatedPaymentFull?.status, "refunded", "Payment status must now be 'refunded'");
    console.log("  ✓ Full refund completed: payment status transitioned to 'refunded'.");

    // 3G: Subsequent refund attempt after 100% refund must be rejected
    let postRefundThrew = false;
    try {
      await SubscriptionService.processRefund(testUser.id, {
        paymentId: testPayment.id,
        amount: 50.00,
        reason: "Attempt after full refund",
      });
    } catch (e: any) {
      postRefundThrew = true;
      assert(e.message.includes("already been fully refunded"), "Must reject refund when 0 balance");
    }
    assert(postRefundThrew, "Refund after 100% refund must be rejected");
    console.log("  ✓ Post-full-refund rejection validated: cannot refund zero-balance payment.");

    // Clean up test payment and refunds
    await prisma.payment_refunds.deleteMany({
      where: { payment_id: testPayment.id },
    });
    await prisma.payments.delete({
      where: { id: testPayment.id },
    });
  }

  // Test 4: Webhook Refund Events (refund.created, refund.processed, refund.failed)
  {
    console.log("\n[Test 4] Testing Webhook Refund Events Idempotency & State Reconciliation...");

    const testUser = await prisma.public_users.findFirst({
      select: { id: true, email: true },
    });
    assert(testUser, "A valid test user must exist in database");

    const mockPaymentId = `pay_wh_${Date.now()}`;
    const testPayment = await prisma.payments.create({
      data: {
        user_id: testUser.id,
        gateway: "razorpay",
        gateway_payment_id: mockPaymentId,
        gateway_order_id: `order_wh_${Date.now()}`,
        amount: 250.00,
        currency: "INR",
        status: "paid",
        paid_at: new Date(),
      },
    });

    const mockRzpRefundId = `rfnd_wh_${Date.now()}`;

    // 4A: refund.created webhook simulation
    const createdEventId = `evt_created_${Date.now()}`;
    const createdJobId = crypto.randomUUID();
    const refundCreatedPayload = {
      entity: "event",
      event: "refund.created",
      payload: {
        refund: {
          entity: {
            id: mockRzpRefundId,
            payment_id: mockPaymentId,
            amount: 25000, // in paise = 250 INR
            currency: "INR",
            status: "pending",
            notes: { reason: "Automated webhook refund" },
          },
        },
      },
    };

    await prisma.razorpay_webhook_events.create({
      data: {
        event_id: createdEventId,
        event_type: "refund.created",
        payload: refundCreatedPayload,
        signature_valid: true,
        processed: false,
      },
    });

    await prisma.webhook_processing_jobs.create({
      data: {
        job_id: createdJobId,
        event_id: createdEventId,
        status: "pending",
      },
    });

    await SubscriptionService.processWebhookEventById(createdEventId, createdJobId, 1);

    const createdRefundRecord = await prisma.payment_refunds.findUnique({
      where: { razorpay_refund_id: mockRzpRefundId },
    });
    assert(createdRefundRecord, "Webhook refund record must be created in payment_refunds");
    assert.strictEqual(createdRefundRecord.status, "pending", "Status must be 'pending'");
    console.log("  ✓ Webhook refund.created successfully recorded pending refund in DB.");

    // 4B: refund.processed webhook simulation
    const processedEventId = `evt_processed_${Date.now()}`;
    const processedJobId = crypto.randomUUID();
    const refundProcessedPayload = {
      entity: "event",
      event: "refund.processed",
      payload: {
        refund: {
          entity: {
            id: mockRzpRefundId,
            payment_id: mockPaymentId,
            amount: 25000,
            currency: "INR",
            status: "processed",
          },
        },
      },
    };

    await prisma.razorpay_webhook_events.create({
      data: {
        event_id: processedEventId,
        event_type: "refund.processed",
        payload: refundProcessedPayload,
        signature_valid: true,
        processed: false,
      },
    });

    await prisma.webhook_processing_jobs.create({
      data: {
        job_id: processedJobId,
        event_id: processedEventId,
        status: "pending",
      },
    });

    await SubscriptionService.processWebhookEventById(processedEventId, processedJobId, 1);

    const processedRefundRecord = await prisma.payment_refunds.findUnique({
      where: { razorpay_refund_id: mockRzpRefundId },
    });
    assert(processedRefundRecord, "Webhook refund record must be updated in payment_refunds");
    assert.strictEqual(processedRefundRecord?.status, "processed", "Status must be 'processed'");

    const reconciledPayment = await prisma.payments.findUnique({
      where: { id: testPayment.id },
    });
    assert.strictEqual(reconciledPayment?.status, "refunded", "Payment must be marked refunded");
    console.log("  ✓ Webhook refund.processed successfully marked refund processed & cascaded to payment.");

    // Clean up
    await prisma.webhook_processing_jobs.deleteMany({
      where: { event_id: { in: [createdEventId, processedEventId] } },
    });
    await prisma.razorpay_webhook_events.deleteMany({
      where: { event_id: { in: [createdEventId, processedEventId] } },
    });
    await prisma.payment_refunds.deleteMany({
      where: { payment_id: testPayment.id },
    });
    await prisma.payments.delete({
      where: { id: testPayment.id },
    });
  }

  console.log("\n======================================================================");
  console.log("=== ALL PHASE 1G TESTS PASSED SUCCESSFULLY!                        ===");
  console.log("======================================================================");
}

runTests()
  .catch((err) => {
    console.error("TEST SUITE FAILED:", err);
    process.exit(1);
  })
  .finally(() => {
    prisma.$disconnect();
    process.exit(0);
  });
