// backend/src/tests/payout-two-actor-rbac-p2c4b2b.test.ts
import assert from "assert";
import { PayoutRbacService, PAYOUT_CAPABILITIES } from "../services/payout-rbac.service";
import { PAYOUT_ERROR_CODES, PartnerPayoutDomainError } from "../validators/partner-payout.schema";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  [FAIL] ${name}:`, err?.stack || err);
  }
}

async function runTests() {
  console.log("=============================================================================");
  console.log("PHASE P2C.4B.2B: TWO-ACTOR VERIFICATION RBAC GUARD TESTS (ISOLATED UNIT)");
  console.log("=============================================================================\n");

  const reviewerUuid = "11111111-1111-4111-8111-111111111111";
  const approverUuid = "22222222-2222-4222-8222-222222222222";
  const superAdminUuid = "33333333-3333-4333-8333-333333333333";
  const partnerOwnerUuid = "44444444-4444-4444-8444-444444444444";

  try {
    PayoutRbacService.setMockStoreOverride(true);
    PayoutRbacService.setMockUserAuthorization(reviewerUuid, { roles: ["financial_reviewer"] });
    PayoutRbacService.setMockUserAuthorization(approverUuid, { roles: ["financial_approver"] });
    PayoutRbacService.setMockUserAuthorization(superAdminUuid, { roles: ["super_admin"] });

    await test("1. Different valid reviewer and approver UUIDs -> allowed", async () => {
      PayoutRbacService.assertReviewerNotSameAsApprover({
        trustedActorUserId: approverUuid,
        persistedReviewerUserId: reviewerUuid,
        partnerOwnerUserId: partnerOwnerUuid,
        entityDescription: "KYC verification",
      });

      // Case-insensitive UUID normalization comparison must allow distinct actors cleanly
      const authCtx = await PayoutRbacService.authorizeTwoActorVerification({
        authUserId: approverUuid.toUpperCase(),
        requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
        persistedRecord: { reviewed_by: reviewerUuid },
        persistedPartner: { user_id: partnerOwnerUuid },
        entityDescription: "KYC verification",
      });

      assert.ok(authCtx.capabilities.includes(PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY));
      assert.strictEqual(authCtx.userId, approverUuid);
    });

    await test("2. Same reviewer and approver UUID -> denied with 409 DUAL_CONTROL_VIOLATION (case-insensitive)", async () => {
      assert.throws(
        () =>
          PayoutRbacService.assertReviewerNotSameAsApprover({
            trustedActorUserId: reviewerUuid,
            persistedReviewerUserId: reviewerUuid.toUpperCase(),
            partnerOwnerUserId: partnerOwnerUuid,
            entityDescription: "KYC verification",
          }),
        (err: any) =>
          err instanceof PartnerPayoutDomainError &&
          err.statusCode === 409 &&
          err.code === PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION
      );

      await assert.rejects(
        () =>
          PayoutRbacService.authorizeTwoActorVerification({
            authUserId: approverUuid,
            requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_APPROVE,
            persistedRecord: { reviewed_by: approverUuid },
            persistedPartner: { user_id: partnerOwnerUuid },
          }),
        (err: any) =>
          err instanceof PartnerPayoutDomainError &&
          err.statusCode === 409 &&
          err.code === PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION
      );
    });

    await test("3. Same UUID with super_admin -> denied (zero role exemption)", async () => {
      await assert.rejects(
        () =>
          PayoutRbacService.authorizeTwoActorVerification({
            authUserId: superAdminUuid,
            requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
            persistedRecord: { reviewed_by: superAdminUuid },
            persistedPartner: { user_id: partnerOwnerUuid },
            entityDescription: "KYC verification",
          }),
        (err: any) =>
          err instanceof PartnerPayoutDomainError &&
          err.statusCode === 409 &&
          err.code === PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION
      );

      // Distinct super_admin approving another reviewer's Stage-1 review succeeds cleanly
      const ctxOk = await PayoutRbacService.authorizeTwoActorVerification({
        authUserId: superAdminUuid,
        requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
        persistedRecord: { reviewed_by: reviewerUuid },
        persistedPartner: { user_id: partnerOwnerUuid },
      });
      assert.ok(ctxOk.roles.includes("super_admin"));
    });

    await test("4. Missing Stage-1 reviewer identity -> fail closed (409 DUAL_CONTROL_VIOLATION)", async () => {
      for (const missingReviewer of [null, undefined, "", "   "]) {
        assert.throws(
          () =>
            PayoutRbacService.assertReviewerNotSameAsApprover({
              trustedActorUserId: approverUuid,
              persistedReviewerUserId: missingReviewer,
              partnerOwnerUserId: partnerOwnerUuid,
            }),
          (err: any) =>
            err instanceof PartnerPayoutDomainError &&
            err.statusCode === 409 &&
            err.code === PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION
        );
      }
    });

    await test("5. Missing authenticated actor identity -> fail closed (403 INSUFFICIENT_PAYOUT_PERMISSION)", async () => {
      for (const missingActor of [null, undefined, "", "   "]) {
        assert.throws(
          () =>
            PayoutRbacService.assertReviewerNotSameAsApprover({
              trustedActorUserId: missingActor,
              persistedReviewerUserId: reviewerUuid,
              partnerOwnerUserId: partnerOwnerUuid,
            }),
          (err: any) =>
            err instanceof PartnerPayoutDomainError &&
            err.statusCode === 403 &&
            err.code === PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );

        await assert.rejects(
          () =>
            PayoutRbacService.authorizeTwoActorVerification({
              authUserId: missingActor,
              requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
              persistedRecord: { reviewed_by: reviewerUuid },
              persistedPartner: { user_id: partnerOwnerUuid },
            }),
          (err: any) =>
            err instanceof PartnerPayoutDomainError &&
            err.statusCode === 403 &&
            err.code === PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
      }
    });

    await test("6. Malformed actor, reviewer, or partner UUID -> fail closed with safe non-sensitive domain error", async () => {
      const malformedInputs = ["admin-1", "12345", "not-a-uuid; DROP TABLE users;", "zzzzzzzz-zzzz-4zzz-8zzz-zzzzzzzzzzzz"];

      for (const badUuid of malformedInputs) {
        assert.throws(
          () =>
            PayoutRbacService.assertReviewerNotSameAsApprover({
              trustedActorUserId: badUuid,
              persistedReviewerUserId: reviewerUuid,
              partnerOwnerUserId: partnerOwnerUuid,
            }),
          (err: any) =>
            err instanceof PartnerPayoutDomainError &&
            err.statusCode === 403 &&
            err.code === PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION &&
            !err.message.includes(badUuid)
        );

        assert.throws(
          () =>
            PayoutRbacService.assertReviewerNotSameAsApprover({
              trustedActorUserId: approverUuid,
              persistedReviewerUserId: badUuid,
              partnerOwnerUserId: partnerOwnerUuid,
            }),
          (err: any) =>
            err instanceof PartnerPayoutDomainError &&
            err.statusCode === 409 &&
            err.code === PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION &&
            !err.message.includes(badUuid)
        );

        assert.throws(
          () =>
            PayoutRbacService.assertReviewerNotSameAsApprover({
              trustedActorUserId: approverUuid,
              persistedReviewerUserId: reviewerUuid,
              partnerOwnerUserId: badUuid,
            }),
          (err: any) =>
            err instanceof PartnerPayoutDomainError &&
            err.statusCode === 403 &&
            err.code === PAYOUT_ERROR_CODES.SELF_ACTION_FORBIDDEN &&
            !err.message.includes(badUuid)
        );
      }
    });

    await test("7. Client-supplied reviewer/approver identity cannot override trusted persisted & server identities", async () => {
      const untrustedClientBody: any = {
        reviewedBy: "99999999-9999-4999-8999-999999999999",
        reviewed_by: "99999999-9999-4999-8999-999999999999",
        approvedBy: "88888888-8888-4888-8888-888888888888",
        actorUserId: "88888888-8888-4888-8888-888888888888",
        role: "super_admin",
      };

      // Even if a malicious client payload spreads extra fields into the workflow context,
      // trusted authUserId (approverUuid) and persisted DB reviewed_by (approverUuid) STILL enforce 409 denial.
      await assert.rejects(
        () =>
          PayoutRbacService.authorizeTwoActorVerification({
            ...untrustedClientBody,
            authUserId: approverUuid,
            requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
            persistedRecord: { reviewed_by: approverUuid },
            persistedPartner: { user_id: partnerOwnerUuid },
          }),
        (err: any) =>
          err instanceof PartnerPayoutDomainError &&
          err.statusCode === 409 &&
          err.code === PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION
      );

      // Self-action ban still blocks even when client sends foreign IDs
      await assert.rejects(
        () =>
          PayoutRbacService.authorizeTwoActorVerification({
            ...untrustedClientBody,
            authUserId: approverUuid,
            requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
            persistedRecord: { reviewed_by: reviewerUuid },
            persistedPartner: { user_id: approverUuid },
          }),
        (err: any) =>
          err instanceof PartnerPayoutDomainError &&
          err.statusCode === 403 &&
          err.code === PAYOUT_ERROR_CODES.SELF_ACTION_FORBIDDEN
      );
    });
  } finally {
    PayoutRbacService.setMockStoreOverride(false);
  }

  console.log("\n=============================================================================");
  console.log(`P2C.4B.2B TWO-ACTOR RBAC TEST SUMMARY: ${passed} PASSED, ${failed} FAILED.`);
  console.log("=============================================================================");
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error("Fatal Two-Actor RBAC test error:", err);
  process.exit(1);
});
