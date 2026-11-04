import assert from "assert";
import crypto from "crypto";
import { prisma, closePrisma } from "../config/prisma";
import { NotificationService } from "../services/notification.service";
import { SchoolService } from "../services/school.service";
import { CouponService } from "../services/coupon.service";
import { SessionService } from "../services/session.service";
import { taxonomy_status_enum, coupon_status_enum } from "@prisma/client";

async function runPrismaIntegrationTests() {
  console.log("\n=======================================================");
  console.log("  PREFIX4MOCK APPLICATION-WIDE PRISMA INTEGRATION TESTS");
  console.log("=======================================================\n");

  let testUserId: string | null = null;
  let testSchoolId: string | null = null;
  let testCouponId: string | null = null;
  const testEmail = `test-prisma-${crypto.randomBytes(4).toString("hex")}@prefix4mock.internal`;

  let passed = 0;
  let failed = 0;

  function pass(desc: string) {
    passed++;
    console.log(`  ✅ [PASS] ${desc}`);
  }

  function fail(desc: string, err: any) {
    failed++;
    console.error(`  ❌ [FAIL] ${desc}:`, err.message || err);
  }

  try {
    // ── Suite 1: Core Prisma Connection & Database Introspection ──
    console.log("🔹 1. Core Prisma Connection & Introspection");
    try {
      const userCount = await prisma.public_users.count();
      assert(typeof userCount === "number", "userCount must be a number");
      pass("1.1: PrismaClient connected to live PostgreSQL and queried public_users");
    } catch (e) {
      fail("1.1: Prisma connection check", e);
    }

    try {
      // Create isolated test user via Prisma
      const user = await prisma.public_users.create({
        data: {
          email: testEmail,
          account_status: "active",
        },
      });
      testUserId = user.id;

      await prisma.user_profiles.create({
        data: {
          user_id: testUserId,
          first_name: "Prisma",
          last_name: "Integration",
          display_name: "Prisma Test User",
          onboarding_completed: true,
        },
      });
      pass("1.2: Created isolated test user and user_profiles via Prisma");
    } catch (e) {
      fail("1.2: User creation via Prisma", e);
    }

    // ── Suite 2: NotificationService via Prisma ──
    console.log("🔹 2. NotificationService (Prisma-backed)");
    try {
      assert(testUserId, "testUserId required");
      const res1 = await NotificationService.sendApprovalEmail(testUserId, testEmail);
      assert.strictEqual(res1.success, true, "First approval email notification must succeed");

      // Verify record exists in prisma.notifications
      const notif = await prisma.notifications.findFirst({
        where: { user_id: testUserId, type: "account_approved" },
      });
      assert(notif, "Notification record must be present in public.notifications");
      assert.strictEqual(notif?.title, "Your Prefix4Mock account has been approved!");

      // Idempotency: second attempt must be deduplicated
      const res2 = await NotificationService.sendApprovalEmail(testUserId, testEmail);
      assert.strictEqual(res2.success, true);
      assert.strictEqual(res2.alreadySent, true, "Duplicate notification must be skipped");
      pass("2.1: NotificationService deduplication and persistence verified via Prisma");
    } catch (e) {
      fail("2.1: NotificationService Prisma test", e);
    }

    // ── Suite 3: SchoolService via Prisma ──
    console.log("🔹 3. SchoolService (Prisma-backed)");
    try {
      assert(testUserId, "testUserId required");
      const randomCode = `UDISE-${crypto.randomBytes(4).toString("hex")}`;
      testSchoolId = await SchoolService.createSchool(testUserId, {
        name: "Prisma Test Academy",
        udise_code: randomCode,
        state: "West Bengal",
        district: "Kolkata",
        block: "Central",
        status: "active",
      });
      assert(testSchoolId, "School ID must be returned");

      const school = await SchoolService.getSchoolDetails(testSchoolId);
      assert.strictEqual(school?.name, "Prisma Test Academy");
      assert.strictEqual(school?.udise_code, randomCode);

      const list = await SchoolService.getSchoolsList({ search: "Prisma Test Academy", limit: 5 });
      assert(list.list.some((s) => s.id === testSchoolId), "Created school must appear in search results");
      pass("3.1: SchoolService CRUD and search verified via Prisma");
    } catch (e) {
      fail("3.1: SchoolService Prisma test", e);
    }

    // ── Suite 4: CouponService via Prisma ──
    console.log("🔹 4. CouponService (Prisma-backed)");
    try {
      assert(testUserId, "testUserId required");
      const couponCode = `PRISMA${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const now = new Date();
      const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

      testCouponId = await CouponService.createCoupon(testUserId, {
        code: couponCode,
        discount_type: "percentage",
        discount_value: 20,
        starts_at: now.toISOString(),
        ends_at: nextMonth.toISOString(),
        status: "active",
        usage_limit: 100,
        per_user_limit: 1,
      });

      assert(testCouponId, "Coupon ID must be returned");

      const couponDetails = await CouponService.getCouponById(testCouponId);
      assert.strictEqual(couponDetails?.code, couponCode);
      assert.strictEqual(couponDetails?.discount_value, 20);

      const kpis = await CouponService.getCouponKPIs();
      assert(kpis.total_coupons > 0, "KPIs must count active coupons");
      pass("4.1: CouponService transaction and KPI aggregation verified via Prisma");
    } catch (e) {
      fail("4.1: CouponService Prisma test", e);
    }

    // ── Suite 5: SessionService Multi-Session Isolation via Prisma ──
    console.log("🔹 5. SessionService Isolation (Prisma-backed)");
    try {
      assert(testUserId, "testUserId required");
      const authUser = {
        id: testUserId,
        email: testEmail,
        role: "student" as const,
        accountStatus: "active",
        onboardingCompleted: true,
      };

      const session1 = await SessionService.createSession(authUser);
      const session2 = await SessionService.createSession(authUser);

      assert(session1.sessionId !== session2.sessionId, "Sessions must have unique IDs");

      const userSessions = await SessionService.getUserSessions(testUserId, session1.sessionId);
      assert(userSessions.length >= 2, "Must list all active sessions");
      const current = userSessions.find((s) => s.id === session1.sessionId);
      const other = userSessions.find((s) => s.id === session2.sessionId);

      assert.strictEqual(current?.isCurrent, true, "Active sessionId must have isCurrent = true");
      assert.strictEqual(other?.isCurrent, false, "Other sessionId must have isCurrent = false");

      // Revoke single session
      await SessionService.revokeSession(session1.sessionId, "user_logout");
      const verified1 = await SessionService.verifySessionToken(session1.accessToken);
      const verified2 = await SessionService.verifySessionToken(session2.accessToken);

      assert.strictEqual(verified1, null, "Revoked session1 must be invalid");
      assert(verified2 !== null, "Session2 must remain valid after Session1 logout");
      pass("5.1: Multi-session independent isolation and targeted revocation verified via Prisma");
    } catch (e) {
      fail("5.1: SessionService Prisma isolation test", e);
    }
  } finally {
    // ── Teardown ──
    console.log("\n🧹 Cleaning up test fixtures via Prisma...");
    try {
      if (testSchoolId) {
        await prisma.schools.deleteMany({ where: { id: testSchoolId } });
      }
      if (testCouponId) {
        await prisma.coupons.deleteMany({ where: { id: testCouponId } });
      }
      if (testUserId) {
        await prisma.notifications.deleteMany({ where: { user_id: testUserId } });
        await prisma.user_sessions.deleteMany({ where: { user_id: testUserId } });
        await prisma.user_profiles.deleteMany({ where: { user_id: testUserId } });
        await prisma.public_users.deleteMany({ where: { id: testUserId } });
      }
      await closePrisma();
      console.log("   Teardown complete. Zero production data affected.");
    } catch (cleanErr: any) {
      console.error("   Teardown warning:", cleanErr.message);
    }
  }

  console.log("\n=======================================================");
  console.log(`  PRISMA INTEGRATION TESTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runPrismaIntegrationTests().catch((e) => {
  console.error("Fatal test runner error:", e);
  process.exit(1);
});

