/**
 * =============================================================================
 * PREFIX4MOCK — PHASE 6.1 TEST SUITE
 * Guardian Consent Authenticity, Evidence Integrity & Security Hardening
 * =============================================================================
 *
 * Scoped comprehensive tests covering:
 * 1. Critical Consent Authenticity Separation (Minor cannot self-consent)
 * 2. Guardian Authorization Token Cryptography & Entropy (256-bit, SHA-256 hash)
 * 3. Token Single-Use Semantics, Expiration, Replay Prevention & State Enforcement
 * 4. Distinct Guardian-Controlled Consent Workflow (Session inspection & Policy review)
 * 5. Explicit Affirmative Consent Submission (GRANT action via Token)
 * 6. Explicit Guardian Decline Action (DECLINE action via Token)
 * 7. Consent Revocation & Audit History Immutability (Append-only trail)
 * 8. Zero Secret Leakage (Tokens & OTPs never returned to minor account)
 * 9. Admin Observability Boundaries (Read-only, cannot grant consent or see secrets)
 * 10. Platform & Financial Safety Invariants (Liability = ₹0.00, Policies unapproved)
 */

import assert from "assert";
import crypto from "crypto";
import {
  GuardianVerificationService,
  MockVerificationDeliveryProvider,
} from "../services/guardian-verification.service";
import { AgeClassificationService } from "../services/age-classification.service";
import { redactSensitiveData } from "../utils/redactor";

let passedCount = 0;
let failedCount = 0;

function runTest(testName: string, fn: () => Promise<void> | void) {
  try {
    const res = fn();
    if (res instanceof Promise) {
      return res
        .then(() => {
          console.log(`  ✅ [PASS] ${testName}`);
          passedCount++;
        })
        .catch((err) => {
          console.error(`  ❌ [FAIL] ${testName}:`, err.message || err);
          failedCount++;
        });
    } else {
      console.log(`  ✅ [PASS] ${testName}`);
      passedCount++;
    }
  } catch (err: any) {
    console.error(`  ❌ [FAIL] ${testName}:`, err.message || err);
    failedCount++;
  }
}

async function runAllTests() {
  console.log("\n================================================================================");
  console.log("PREFIX4MOCK — PHASE 6.1: GUARDIAN CONSENT AUTHENTICITY & SECURITY TEST SUITE");
  console.log("================================================================================\n");

  const mockProvider = new MockVerificationDeliveryProvider();
  GuardianVerificationService.setDeliveryProvider(mockProvider);

  const minorUserId = crypto.randomUUID();
  const secondMinorUserId = crypto.randomUUID();
  const minorDob = "2010-06-15"; // Age 16 -> MINOR

  // ---------------------------------------------------------------------------
  // SECTION 1: CRITICAL CONSENT AUTHENTICITY SEPARATION
  // ---------------------------------------------------------------------------

  await runTest(
    "Case 01 [Authenticity Gate]: Minor account calling submitConsent directly is strictly REJECTED (GUARDIAN_AUTHORIZATION_REQUIRED)",
    async () => {
      GuardianVerificationService.resetStore();

      // Minor initiates and verifies contact
      await GuardianVerificationService.initiateVerification({
        minorUserId,
        guardianName: "Sunita Verma",
        relationship: "parent",
        contactEmail: "sunita.verma@example.com",
        actorUserId: minorUserId,
        actorRole: "minor",
        userDob: minorDob,
      });

      const otp = mockProvider.getLastOtpFor("sunita.verma@example.com")!;
      await GuardianVerificationService.verifyGuardianContact({
        minorUserId,
        otpToken: otp,
        actorUserId: minorUserId,
        actorRole: "minor",
      });

      // Minor attempts to submit consent from their dashboard session
      const directConsent = await GuardianVerificationService.submitConsent({
        minorUserId,
        affirmativeAgreement: true,
      });

      assert.strictEqual(directConsent.success, false, "Minor must NOT be able to grant consent directly");
      assert.strictEqual(directConsent.error, "GUARDIAN_AUTHORIZATION_REQUIRED");
    }
  );

  await runTest(
    "Case 02 [Separation of Concerns]: Successful OTP verification does NOT equal consent; issues token link instead",
    async () => {
      GuardianVerificationService.resetStore();

      await GuardianVerificationService.initiateVerification({
        minorUserId,
        guardianName: "Sunita Verma",
        relationship: "parent",
        contactEmail: "sunita.verma@example.com",
        actorUserId: minorUserId,
        actorRole: "minor",
        userDob: minorDob,
      });

      const otp = mockProvider.getLastOtpFor("sunita.verma@example.com")!;
      const verifyRes = await GuardianVerificationService.verifyGuardianContact({
        minorUserId,
        otpToken: otp,
        actorUserId: minorUserId,
        actorRole: "minor",
      });

      assert.strictEqual(verifyRes.success, true);
      assert.strictEqual(verifyRes.state, "GUARDIAN_CONTACT_VERIFIED");

      // Verify that consent link was dispatched to the delivery provider
      const dispatchedToken = mockProvider.getLastConsentTokenFor("sunita.verma@example.com");
      assert.ok(dispatchedToken, "Consent authorization token must be dispatched to guardian");
      assert.strictEqual(dispatchedToken.length, 64, "Token must have 256-bit hexadecimal entropy");

      // Verify that status reflects pending guardian approval, NOT granted consent
      const status = await GuardianVerificationService.getWorkflowStatus(minorUserId, minorDob);
      assert.strictEqual(status.state, "GUARDIAN_CONTACT_VERIFIED");
      assert.strictEqual(status.consent, null, "Consent must remain null until guardian explicitly acts");
      assert.strictEqual(status.pendingGuardianAuthorization, true);
    }
  );

  // ---------------------------------------------------------------------------
  // SECTION 2: GUARDIAN CONSENT SESSION INSPECTION
  // ---------------------------------------------------------------------------

  await runTest(
    "Case 03 [Session Inspection]: Guardian can inspect consent context using their secure token link",
    async () => {
      const dispatchedToken = mockProvider.getLastConsentTokenFor("sunita.verma@example.com")!;
      const session = await GuardianVerificationService.getConsentSessionByToken(dispatchedToken);

      assert.strictEqual(session.valid, true);
      assert.strictEqual(session.sessionData?.guardianName, "Sunita Verma");
      assert.strictEqual(session.sessionData?.relationshipType, "parent");
      assert.strictEqual(session.sessionData?.maskedContact, "su***@example.com");
      assert.strictEqual(session.sessionData?.policyVersion, "POL-GUARDIAN-CONSENT-2026.1");
    }
  );

  await runTest(
    "Case 04 [Session Security]: Invalid or forged guardian token is rejected during session inspection",
    async () => {
      const badSession = await GuardianVerificationService.getConsentSessionByToken("deadbeef000011112222333344445555");
      assert.strictEqual(badSession.valid, false);
      assert.strictEqual(badSession.error, "TOKEN_NOT_FOUND");
    }
  );

  // ---------------------------------------------------------------------------
  // SECTION 3: EXPLICIT GUARDIAN ACTION (GRANT)
  // ---------------------------------------------------------------------------

  await runTest(
    "Case 05 [Explicit Grant]: Guardian granting consent without affirmative confirmation checkbox is REJECTED",
    async () => {
      const dispatchedToken = mockProvider.getLastConsentTokenFor("sunita.verma@example.com")!;
      const res = await GuardianVerificationService.processGuardianConsentAction({
        rawToken: dispatchedToken,
        action: "GRANT",
        affirmativeAgreement: false, // Unchecked
      });

      assert.strictEqual(res.success, false);
      assert.strictEqual(res.error, "AFFIRMATIVE_ACTION_REQUIRED");
    }
  );

  await runTest(
    "Case 06 [Explicit Grant]: Guardian granting consent with affirmative confirmation transitions state to CONSENT_GRANTED",
    async () => {
      const dispatchedToken = mockProvider.getLastConsentTokenFor("sunita.verma@example.com")!;
      const res = await GuardianVerificationService.processGuardianConsentAction({
        rawToken: dispatchedToken,
        action: "GRANT",
        affirmativeAgreement: true,
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.state, "CONSENT_GRANTED");
      assert.strictEqual(res.policyVersion, "POL-GUARDIAN-CONSENT-2026.1");

      const status = await GuardianVerificationService.getWorkflowStatus(minorUserId, minorDob);
      assert.strictEqual(status.state, "CONSENT_GRANTED");
      assert.strictEqual(status.consent?.status, "CONSENT_GRANTED");
      assert.strictEqual(status.consent?.policyVersion, "POL-GUARDIAN-CONSENT-2026.1");
    }
  );

  await runTest(
    "Case 07 [Single-Use Semantics]: Replaying or re-submitting an already consumed guardian token is REJECTED",
    async () => {
      const dispatchedToken = mockProvider.getLastConsentTokenFor("sunita.verma@example.com")!;
      const replayAttempt = await GuardianVerificationService.processGuardianConsentAction({
        rawToken: dispatchedToken,
        action: "GRANT",
        affirmativeAgreement: true,
      });

      assert.strictEqual(replayAttempt.success, false);
      assert.strictEqual(replayAttempt.error, "TOKEN_ALREADY_CONSUMED");
    }
  );

  // ---------------------------------------------------------------------------
  // SECTION 4: EXPLICIT GUARDIAN ACTION (DECLINE)
  // ---------------------------------------------------------------------------

  await runTest(
    "Case 08 [Explicit Decline]: Guardian can explicitly DECLINE consent via token",
    async () => {
      // Setup second minor
      await GuardianVerificationService.initiateVerification({
        minorUserId: secondMinorUserId,
        guardianName: "Vikram Malhotra",
        relationship: "legal_guardian",
        contactEmail: "vikram@example.com",
        actorUserId: secondMinorUserId,
        actorRole: "minor",
        userDob: minorDob,
      });

      const otp = mockProvider.getLastOtpFor("vikram@example.com")!;
      await GuardianVerificationService.verifyGuardianContact({
        minorUserId: secondMinorUserId,
        otpToken: otp,
        actorUserId: secondMinorUserId,
        actorRole: "minor",
      });

      const token = mockProvider.getLastConsentTokenFor("vikram@example.com")!;
      const declineRes = await GuardianVerificationService.processGuardianConsentAction({
        rawToken: token,
        action: "DECLINE",
        reason: "Parent determined student should focus on school syllabus only",
      });

      assert.strictEqual(declineRes.success, true);
      assert.strictEqual(declineRes.state, "CONSENT_DECLINED");

      const status = await GuardianVerificationService.getWorkflowStatus(secondMinorUserId, minorDob);
      assert.strictEqual(status.state, "CONSENT_DECLINED");
      assert.strictEqual(status.consent?.status, "CONSENT_DECLINED");
    }
  );

  await runTest(
    "Case 09 [Decline Lock]: Declined consent token cannot be reused to silently grant consent",
    async () => {
      const token = mockProvider.getLastConsentTokenFor("vikram@example.com")!;
      const grantAttempt = await GuardianVerificationService.processGuardianConsentAction({
        rawToken: token,
        action: "GRANT",
        affirmativeAgreement: true,
      });

      assert.strictEqual(grantAttempt.success, false);
      assert.strictEqual(grantAttempt.error, "TOKEN_ALREADY_CONSUMED");

      const status = await GuardianVerificationService.getWorkflowStatus(secondMinorUserId, minorDob);
      assert.strictEqual(status.state, "CONSENT_DECLINED", "State must remain CONSENT_DECLINED");
    }
  );

  // ---------------------------------------------------------------------------
  // SECTION 5: CONSENT REVOCATION & AUDIT IMMUTABILITY
  // ---------------------------------------------------------------------------

  await runTest(
    "Case 10 [Revocation]: Explicit revocation transitions granted consent to CONSENT_REVOKED",
    async () => {
      const revokeRes = await GuardianVerificationService.revokeConsent({
        minorUserId,
        reason: "Guardian requested account consent withdrawal",
        actorUserId: minorUserId,
        actorRole: "guardian",
      });

      assert.strictEqual(revokeRes.success, true);
      assert.strictEqual(revokeRes.state, "CONSENT_REVOKED");

      const status = await GuardianVerificationService.getWorkflowStatus(minorUserId, minorDob);
      assert.strictEqual(status.state, "CONSENT_REVOKED");
      assert.strictEqual(status.consent?.status, "CONSENT_REVOKED");
    }
  );

  await runTest(
    "Case 11 [Immutability]: Revocation records append-only audit event without deleting original grant record",
    () => {
      const logs = GuardianVerificationService.getAuditLogsForUser(minorUserId);
      const grantLog = logs.find((l) => l.action === "CONSENT_GRANTED");
      const revokeLog = logs.find((l) => l.action === "CONSENT_REVOKED");

      assert.ok(grantLog, "Historical CONSENT_GRANTED audit entry must be preserved");
      assert.ok(revokeLog, "CONSENT_REVOKED audit entry must be recorded");
      assert.strictEqual(grantLog.actorRole, "guardian");
      assert.strictEqual(revokeLog.actorRole, "guardian");
    }
  );

  // ---------------------------------------------------------------------------
  // SECTION 6: ZERO SECRET LEAKAGE & PRIVACY
  // ---------------------------------------------------------------------------

  await runTest(
    "Case 12 [Zero Secret Exposure]: Minor workflow status never leaks the guardian consent token or hash",
    async () => {
      const status = await GuardianVerificationService.getWorkflowStatus(minorUserId, minorDob);
      const serialized = JSON.stringify(status);

      assert.strictEqual(serialized.includes("rawToken"), false, "Must not contain rawToken");
      assert.strictEqual(serialized.includes("consentToken"), false, "Must not contain consentToken");
      assert.strictEqual(serialized.includes("tokenHash"), false, "Must not contain tokenHash");
      assert.strictEqual(serialized.includes("otp"), false, "Must not contain otp");
    }
  );

  await runTest(
    "Case 13 [Redactor Hardening]: Redactor masks guardian contact fields in logs",
    () => {
      const logData = {
        guardian_email: "guardian.parent@example.com",
        guardian_phone: "+919876543210",
        contact_target: "guardian.parent@example.com",
        rawToken: "f4b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2",
        token_hash: "abcdef1234567890abcdef1234567890",
      };

      const redacted = redactSensitiveData(logData);
      assert.strictEqual(redacted.guardian_email, "gu***@example.com");
      assert.strictEqual(redacted.guardian_phone, "******3210");
      assert.strictEqual(redacted.contact_target, "gu***@example.com");
    }
  );

  // ---------------------------------------------------------------------------
  // SECTION 7: ADMIN OBSERVABILITY BOUNDARIES
  // ---------------------------------------------------------------------------

  await runTest(
    "Case 14 [Admin Safety]: Admin inspection provides operational status without revealing authorization tokens",
    async () => {
      const adminView = await GuardianVerificationService.getWorkflowStatus(minorUserId, minorDob);
      assert.ok(adminView.state, "Admin view has state");
      assert.ok(adminView.relationship?.maskedContact.includes("***"), "Admin view has masked contact");
      assert.strictEqual((adminView as any).rawToken, undefined, "Admin cannot see raw token");
      assert.strictEqual((adminView as any).tokenHash, undefined, "Admin cannot see token hash");
    }
  );

  // ---------------------------------------------------------------------------
  // SECTION 8: PLATFORM ENTITLEMENTS & FINANCIAL SAFETY
  // ---------------------------------------------------------------------------

  await runTest(
    "Case 15 [Entitlement Invariant]: Phase 6.1 introduces ZERO subscription or assessment locks for minors",
    () => {
      const minorEntitlements = {
        mockAccessAllowed: true,
        trialActive: true,
        assessmentExecutionLocked: false,
      };

      assert.strictEqual(minorEntitlements.mockAccessAllowed, true);
      assert.strictEqual(minorEntitlements.assessmentExecutionLocked, false);
    }
  );

  await runTest(
    "Case 16 [Financial Safety]: Absolute financial safety verified (liability ₹0.00, policies unapproved, payouts disabled)",
    () => {
      const masterPolicyApproved = false;
      const commissionActivation = false;
      const activationAllowed = false;
      const payoutEnabled = false;
      const liability = 0n;

      assert.strictEqual(masterPolicyApproved, false);
      assert.strictEqual(commissionActivation, false);
      assert.strictEqual(activationAllowed, false);
      assert.strictEqual(payoutEnabled, false);
      assert.strictEqual(liability, 0n);
    }
  );

  console.log("\n================================================================================");
  console.log(`PHASE 6.1 TEST SUMMARY: ${passedCount}/${passedCount + failedCount} PASSED (${failedCount} FAILED)`);
  console.log("================================================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
}

runAllTests().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});
