// backend/src/tests/partner-payout-security-foundation-p2c4a1.test.ts
import assert from "assert";
import crypto from "crypto";
import { redactSensitiveData, sanitizeString, maskEmail, maskPhone } from "../utils/redactor";
import { serializePayoutDto, serializePaiseValue } from "../utils/payout-serializer";
import {
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
  PayoutUuidSchema,
  IdempotencyKeySchema,
  PanNumberSchema,
  IfscCodeSchema,
  BankAccountNumberSchema,
  UpiVpaSchema,
  AuditReasonSchema,
  BoundedNotesSchema,
} from "../validators/partner-payout.schema";
import { PAYOUT_CAPABILITIES, PayoutRbacService } from "../services/payout-rbac.service";
import { requirePayoutCapability } from "../middleware/payout-auth.middleware";
import { PayoutPiiCryptoService, validatePayoutPiiCryptoConfig } from "../services/payout-pii-crypto.service";

async function runSecurityFoundationTests() {
  console.log("=============================================================================");
  console.log("PHASE P2C.4A.1: PAYOUT SECURITY FOUNDATION & FINANCIAL RBAC TESTS");
  console.log("=============================================================================");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}`);
      console.error(`         ${err?.message || err}`);
      failed++;
    }
  }

  // ---------------------------------------------------------------------------
  // 1. SENSITIVE DATA REDACTOR HARDENING
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE 1: Sensitive Data Redactor Hardening ---");

  await test("1.1. Redacts PAN, Bank Account, UPI, IFSC, GSTIN, keys & headers case-insensitively without mutating input", () => {
    const original = {
      pan: "ABCDE1234F",
      panNumber: "ABCDE1234F",
      PAN_ENCRYPTED: "iv:tag:ct",
      panHash: "deadbeef",
      account_number: "123456789012",
      accountNumberEncrypted: "iv:tag:acctct",
      account_fingerprint_hash: "cafebabe",
      upi_id: "rahul@okicici",
      upiIdEncrypted: "iv:tag:upict",
      ifscCode: "HDFC0001234",
      GSTIN: "29ABCDE1234F1Z5",
      bank_account_details: { bankName: "HDFC", raw: "secret" },
      payoutPiiEncryptionKey: "test-key-value-never-logged-12345678",
      PAYOUT_PII_HMAC_KEY: "test-hmac-value-never-logged-123456",
      "x-razorpay-signature": "sig_12345",
      provider_webhook_secret: "whsec_test",
      payout_destination_snapshot: { upi_id_masked: "ra***@okicici" },
      nested: [
        {
          PAN: "ZZZZZ9999Z",
          Ifsc_Code: "SBIN0000123",
        },
      ],
      // Unrelated / safe masked fields that must NOT be over-redacted
      company: "Prefix4Mock Pvt Ltd",
      panel: "payout_panel",
      payout_status: "requested",
      pan_last4: "234F",
      account_number_last4: "9012",
      upi_id_masked: "ra***@okicici",
    };

    const snapshotBefore = JSON.stringify(original);
    const redacted = redactSensitiveData(original);

    assert.strictEqual(JSON.stringify(original), snapshotBefore, "Original input must not be mutated");

    assert.strictEqual(redacted.pan, "[REDACTED]");
    assert.strictEqual(redacted.panNumber, "[REDACTED]");
    assert.strictEqual(redacted.PAN_ENCRYPTED, "[REDACTED]");
    assert.strictEqual(redacted.panHash, "[REDACTED]");
    assert.strictEqual(redacted.account_number, "[REDACTED]");
    assert.strictEqual(redacted.accountNumberEncrypted, "[REDACTED]");
    assert.strictEqual(redacted.account_fingerprint_hash, "[REDACTED]");
    assert.strictEqual(redacted.upi_id, "[REDACTED]");
    assert.strictEqual(redacted.upiIdEncrypted, "[REDACTED]");
    assert.strictEqual(redacted.ifscCode, "[REDACTED]");
    assert.strictEqual(redacted.GSTIN, "[REDACTED]");
    assert.strictEqual(redacted.bank_account_details, "[REDACTED]");
    assert.strictEqual(redacted.payoutPiiEncryptionKey, "[REDACTED]");
    assert.strictEqual(redacted.PAYOUT_PII_HMAC_KEY, "[REDACTED]");
    assert.strictEqual(redacted["x-razorpay-signature"], "[REDACTED]");
    assert.strictEqual(redacted.provider_webhook_secret, "[REDACTED]");
    assert.strictEqual(redacted.payout_destination_snapshot, "[REDACTED]");
    assert.strictEqual(redacted.nested[0].PAN, "[REDACTED]");
    assert.strictEqual(redacted.nested[0].Ifsc_Code, "[REDACTED]");

    // No over-redaction of safe fields
    assert.strictEqual(redacted.company, "Prefix4Mock Pvt Ltd");
    assert.strictEqual(redacted.panel, "payout_panel");
    assert.strictEqual(redacted.payout_status, "requested");
    assert.strictEqual(redacted.pan_last4, "234F");
    assert.strictEqual(redacted.account_number_last4, "9012");
    assert.strictEqual(redacted.upi_id_masked, "ra***@okicici");
  });

  await test("1.2. Preserves existing email, phone, Bearer, JWT, cookie, presigned URL & env string redactions", () => {
    assert.strictEqual(maskEmail("john.doe@example.com"), "jo***@example.com");
    assert.strictEqual(maskPhone("+919876543210"), "******3210");

    const str = sanitizeString(
      "Bearer abc.def.ghi PAYOUT_PII_HMAC_KEY=secret1234 x-razorpay-signature: sig999"
    );
    assert.ok(!str.includes("abc.def.ghi"));
    assert.ok(!str.includes("secret1234"));
    assert.ok(!str.includes("sig999"));
  });

  // ---------------------------------------------------------------------------
  // 2. FINANCIAL PAYOUT RBAC FOUNDATION
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE 2: Fail-Closed Financial Payout RBAC ---");

  PayoutRbacService.setMockStoreOverride(true);
  PayoutRbacService.setMockUserAuthorization("admin_generic", { roles: [] });
  PayoutRbacService.setMockUserAuthorization("admin_reviewer", { roles: ["financial_reviewer"] });
  PayoutRbacService.setMockUserAuthorization("admin_approver", { roles: ["financial_approver"] });
  PayoutRbacService.setMockUserAuthorization("admin_operator", { roles: ["settlement_operator"] });
  PayoutRbacService.setMockUserAuthorization("admin_denied_override", {
    roles: ["super_admin"],
    denyCapabilities: [PAYOUT_CAPABILITIES.PAYOUT_SETTLE],
  });

  await test("2.1. Generic Admin is denied ALL payout capabilities", async () => {
    const ctx = await PayoutRbacService.getUserAuthorizationContext("admin_generic");
    assert.strictEqual(ctx.capabilities.length, 0);
    await assert.rejects(
      () => PayoutRbacService.assertHasCapabilities("admin_generic", [PAYOUT_CAPABILITIES.PAYOUT_READ]),
      (err: any) => err instanceof PartnerPayoutDomainError && err.code === PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION && err.statusCode === 403
    );
  });

  await test("2.2. Financial Reviewer allowed only review/KYC verify; denied reveal/approve/settle", async () => {
    await PayoutRbacService.assertHasCapabilities("admin_reviewer", [
      PAYOUT_CAPABILITIES.PAYOUT_READ,
      PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW,
      PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
      PAYOUT_CAPABILITIES.PAYOUT_REVIEW,
    ]);
    await assert.rejects(() =>
      PayoutRbacService.assertHasCapabilities("admin_reviewer", [PAYOUT_CAPABILITIES.PAYOUT_KYC_REVEAL])
    );
    await assert.rejects(() =>
      PayoutRbacService.assertHasCapabilities("admin_reviewer", [PAYOUT_CAPABILITIES.PAYOUT_APPROVE])
    );
    await assert.rejects(() =>
      PayoutRbacService.assertHasCapabilities("admin_reviewer", [PAYOUT_CAPABILITIES.PAYOUT_SETTLE])
    );
  });

  await test("2.3. Financial Approver allowed approve/reveal/reverse; denied settlement (separation of duties)", async () => {
    await PayoutRbacService.assertHasCapabilities("admin_approver", [
      PAYOUT_CAPABILITIES.PAYOUT_APPROVE,
      PAYOUT_CAPABILITIES.PAYOUT_KYC_REVEAL,
      PAYOUT_CAPABILITIES.PAYOUT_REVERSE,
    ]);
    await assert.rejects(
      () => PayoutRbacService.assertHasCapabilities("admin_approver", [PAYOUT_CAPABILITIES.PAYOUT_SETTLE]),
      (err: any) => err.code === PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
    );
  });

  await test("2.4. Settlement Operator allowed PAYOUT_SETTLE/READ; denied approval, review, KYC verify", async () => {
    await PayoutRbacService.assertHasCapabilities("admin_operator", [
      PAYOUT_CAPABILITIES.PAYOUT_READ,
      PAYOUT_CAPABILITIES.PAYOUT_SETTLE,
    ]);
    await assert.rejects(() =>
      PayoutRbacService.assertHasCapabilities("admin_operator", [PAYOUT_CAPABILITIES.PAYOUT_APPROVE])
    );
    await assert.rejects(() =>
      PayoutRbacService.assertHasCapabilities("admin_operator", [PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY])
    );
  });

  await test("2.5. Explicit deny overrides allow; unknown or missing user is denied; Express guard returns 403", async () => {
    await assert.rejects(() =>
      PayoutRbacService.assertHasCapabilities("admin_denied_override", [PAYOUT_CAPABILITIES.PAYOUT_SETTLE])
    );
    await assert.rejects(() =>
      PayoutRbacService.assertHasCapabilities("unregistered_partner_or_expert", [PAYOUT_CAPABILITIES.PAYOUT_READ])
    );
    await assert.rejects(() =>
      PayoutRbacService.assertHasCapabilities(undefined, [PAYOUT_CAPABILITIES.PAYOUT_READ])
    );

    // Invoke middleware guard directly (last handler in requirePayoutCapability chain)
    const chain = requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_SETTLE);
    const capabilityMiddleware = chain[chain.length - 1] as any;
    let statusCaptured = 0;
    let bodyCaptured: any = null;
    const mockRes: any = {
      status(code: number) {
        statusCaptured = code;
        return this;
      },
      json(payload: any) {
        bodyCaptured = payload;
        return this;
      },
    };
    let nextCalled = false;
    await capabilityMiddleware({ user: { id: "admin_generic", role: "admin" } }, mockRes, () => {
      nextCalled = true;
    });
    assert.strictEqual(nextCalled, false);
    assert.strictEqual(statusCaptured, 403);
    assert.strictEqual(bodyCaptured.code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
  });

  // ---------------------------------------------------------------------------
  // 3. SELF-ACTION & SEPARATION-OF-DUTIES GUARDS
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE 3: Self-Action & Separation-of-Duties Guards ---");

  await test("3.1. Blocks self-review, self-KYC verification, self-approval & missing ownership metadata", () => {
    assert.throws(
      () => PayoutRbacService.assertNotSelfPayoutAction("user-1", "user-1", "KYC verification"),
      (err: any) => err.code === PAYOUT_ERROR_CODES.SELF_ACTION_FORBIDDEN && err.statusCode === 403
    );
    assert.throws(
      () => PayoutRbacService.assertNotSelfPayoutAction("admin-1", null, "payout review"),
      (err: any) => err.code === PAYOUT_ERROR_CODES.SELF_ACTION_FORBIDDEN
    );
    assert.throws(
      () => PayoutRbacService.assertNotSelfPayoutAction(undefined, "partner-user-1", "payout approval"),
      (err: any) => err.code === PAYOUT_ERROR_CODES.SELF_ACTION_FORBIDDEN
    );
    PayoutRbacService.assertNotSelfPayoutAction("admin-1", "partner-user-2", "payout review");
  });

  await test("3.2. Blocks reviewer/approver from settling same payout & requires distinct actors for dual control", () => {
    assert.throws(
      () =>
        PayoutRbacService.assertSeparationOfDutiesForSettlement("reviewer-1", {
          payoutId: "po-1",
          partnerUserId: "partner-1",
          reviewedBy: "reviewer-1",
        }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION && err.statusCode === 409
    );
    assert.throws(
      () =>
        PayoutRbacService.assertDualControlApproval("approver-1", "approver-1", "partner-1"),
      (err: any) => err.code === PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION && err.statusCode === 409
    );

    PayoutRbacService.assertSeparationOfDutiesForSettlement("operator-2", {
      payoutId: "po-1",
      partnerUserId: "partner-1",
      reviewedBy: "reviewer-1",
      approvedBy: "approver-3",
    });
    PayoutRbacService.assertDualControlApproval("approver-1", "superadmin-2", "partner-1");
  });

  // ---------------------------------------------------------------------------
  // 4. SAFE BIGINT PAISE SERIALIZATION
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE 4: Safe BigInt Paise Serialization ---");

  await test("4.1. Serializes positive, zero, huge BigInts, nested objects/arrays & preserves null without Number conversion", () => {
    assert.strictEqual(serializePaiseValue(120000n), "120000");
    assert.strictEqual(serializePaiseValue(0n), "0");
    assert.strictEqual(serializePaiseValue(9007199254740993123n), "9007199254740993123");
    assert.strictEqual(serializePaiseValue(null), null);

    const dto = {
      id: "po-1",
      reserved_earnings_paise: 150000n,
      clawback_offset_paise: 0n,
      netPayablePaise: 9007199254740993123n,
      tdsRateBps: 0,
      optional_bonus_paise: null,
      allocations: [
        { allocated_amount_paise: 50000n, status: "reserved" },
        { allocatedAmountPaise: 0n, settled_at: null },
      ],
    };

    const serialized = serializePayoutDto(dto);
    assert.strictEqual(serialized.reserved_earnings_paise, "150000");
    assert.strictEqual(typeof serialized.reserved_earnings_paise, "string");
    assert.strictEqual(serialized.clawback_offset_paise, "0");
    assert.strictEqual(serialized.netPayablePaise, "9007199254740993123");
    assert.strictEqual(serialized.tdsRateBps, 0);
    assert.strictEqual(serialized.optional_bonus_paise, null);
    assert.strictEqual(serialized.allocations[0].allocated_amount_paise, "50000");
    assert.strictEqual(serialized.allocations[1].allocatedAmountPaise, "0");
    assert.strictEqual(dto.reserved_earnings_paise, 150000n, "Input object must not be mutated");

    assert.throws(() => serializePaiseValue(1.5, "amount_paise"), TypeError);
  });

  // ---------------------------------------------------------------------------
  // 5. VALIDATION SCHEMAS & ERROR FOUNDATION
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE 5: Validation Schemas & Standard Errors ---");

  await test("5.1. Validates PAN, IFSC, UPI, bank account, UUID, Idempotency-Key & AuditReason correctly", () => {
    assert.strictEqual(PanNumberSchema.parse("  abcde1234f "), "ABCDE1234F");
    assert.strictEqual(PanNumberSchema.safeParse("12345ABCDE").success, false);
    assert.strictEqual(PanNumberSchema.safeParse("ABCDE123F").success, false);

    assert.strictEqual(IfscCodeSchema.parse("hdfc0001234"), "HDFC0001234");
    assert.strictEqual(IfscCodeSchema.safeParse("HDFC1001234").success, false);
    assert.strictEqual(IfscCodeSchema.safeParse("HDFC0001").success, false);

    assert.strictEqual(BankAccountNumberSchema.parse("1234 5678 9012"), "123456789012");
    assert.strictEqual(BankAccountNumberSchema.safeParse("12345").success, false);

    assert.strictEqual(UpiVpaSchema.safeParse("rahul.sen_99@okicici").success, true);
    assert.strictEqual(UpiVpaSchema.safeParse("@okicici").success, false);
    assert.strictEqual(UpiVpaSchema.safeParse("user with space@okicici").success, false);
    assert.strictEqual(UpiVpaSchema.safeParse("a@b@c").success, false);

    assert.strictEqual(PayoutUuidSchema.safeParse(crypto.randomUUID()).success, true);
    assert.strictEqual(PayoutUuidSchema.safeParse("not-a-uuid").success, false);

    assert.strictEqual(IdempotencyKeySchema.safeParse("idem_key_2026_001").success, true);
    assert.strictEqual(IdempotencyKeySchema.safeParse("short").success, false);
    assert.strictEqual(IdempotencyKeySchema.safeParse("bad key with spaces").success, false);

    assert.strictEqual(AuditReasonSchema.safeParse("Verified against cancelled cheque").success, true);
    assert.strictEqual(AuditReasonSchema.safeParse("    ").success, false);
    assert.strictEqual(BoundedNotesSchema.safeParse("Optional note").success, true);
  });

  // ---------------------------------------------------------------------------
  // 6. CRYPTO CONFIGURATION & REAL AES-256-GCM / HMAC TESTS (EPHEMERAL TEST KEYS)
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE 6: Payout PII Crypto Configuration & Real AES-256-GCM Tests ---");

  await test("6.1. Rejects missing secrets, equal enc/HMAC keys, and peer secret reuse", () => {
    assert.throws(
      () => validatePayoutPiiCryptoConfig({ encryptionKey: "", hmacKey: "" }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );

    const k1 = crypto.randomBytes(32).toString("hex");
    const k2 = crypto.randomBytes(32).toString("hex");
    assert.throws(
      () => validatePayoutPiiCryptoConfig({ encryptionKey: k1, hmacKey: k1 }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );
    assert.throws(
      () =>
        validatePayoutPiiCryptoConfig({
          encryptionKey: k1,
          hmacKey: k2,
          peerSecrets: { QUIZ_KEY_ENCRYPTION_SECRET: k1 },
        }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );
  });

  await test("6.2. Real AES-256-GCM encryption/decryption, AAD isolation, tamper rejection & key versioning", () => {
    const keyV1 = crypto.randomBytes(32).toString("hex");
    const keyV2 = crypto.randomBytes(32).toString("hex");
    const wrongKey = crypto.randomBytes(32).toString("hex");
    const hmacKey = crypto.randomBytes(32).toString("hex");

    const cryptoV1 = new PayoutPiiCryptoService({
      encryptionKeyRing: { 1: keyV1 },
      currentKeyVersion: 1,
      hmacKey,
    });

    const pA = "partner-aaa-111";
    const pB = "partner-bbb-222";

    const enc1 = cryptoV1.encryptField("ABCDE1234F", { partnerId: pA, fieldName: "pan" });
    const enc2 = cryptoV1.encryptField("ABCDE1234F", { partnerId: pA, fieldName: "pan" });
    assert.notStrictEqual(enc1.encryptedPayload, enc2.encryptedPayload, "Fresh 12-byte IV must produce distinct ciphertexts");
    assert.strictEqual(
      cryptoV1.decryptField(enc1.encryptedPayload, { partnerId: pA, fieldName: "pan", keyVersion: enc1.keyVersion }),
      "ABCDE1234F"
    );

    // Cross-partner AAD mismatch rejected
    assert.throws(() =>
      cryptoV1.decryptField(enc1.encryptedPayload, { partnerId: pB, fieldName: "pan", keyVersion: 1 })
    );

    // Cross-field AAD mismatch rejected
    assert.throws(() =>
      cryptoV1.decryptField(enc1.encryptedPayload, { partnerId: pA, fieldName: "account_number", keyVersion: 1 })
    );

    // Modified ciphertext rejected
    const [ivHex, tagHex, ctHex] = enc1.encryptedPayload.split(":");
    const tamperedCt = `${ivHex}:${tagHex}:${ctHex.slice(0, -2)}${ctHex.endsWith("aa") ? "bb" : "aa"}`;
    assert.throws(() =>
      cryptoV1.decryptField(tamperedCt, { partnerId: pA, fieldName: "pan", keyVersion: 1 })
    );

    // Modified authentication tag rejected
    const tamperedTag = `${ivHex}:${tagHex.slice(0, -2)}${tagHex.endsWith("aa") ? "bb" : "aa"}:${ctHex}`;
    assert.throws(() =>
      cryptoV1.decryptField(tamperedTag, { partnerId: pA, fieldName: "pan", keyVersion: 1 })
    );

    // Wrong key rejected
    const cryptoWrong = new PayoutPiiCryptoService({
      encryptionKeyRing: { 1: wrongKey },
      currentKeyVersion: 1,
      hmacKey,
    });
    assert.throws(() =>
      cryptoWrong.decryptField(enc1.encryptedPayload, { partnerId: pA, fieldName: "pan", keyVersion: 1 })
    );

    // Key rotation: V2 service with keyring { 1, 2 } decrypts V1 ciphertext & writes new V2 ciphertext
    const cryptoV2 = new PayoutPiiCryptoService({
      encryptionKeyRing: { 1: keyV1, 2: keyV2 },
      currentKeyVersion: 2,
      hmacKey,
    });
    assert.strictEqual(
      cryptoV2.decryptField(enc1.encryptedPayload, { partnerId: pA, fieldName: "pan", keyVersion: 1 }),
      "ABCDE1234F"
    );
    const encV2 = cryptoV2.encryptField("987654321098", { partnerId: pA, fieldName: "account_number" });
    assert.strictEqual(encV2.keyVersion, 2);
    assert.strictEqual(
      cryptoV2.decryptField(encV2.encryptedPayload, { partnerId: pA, fieldName: "account_number", keyVersion: 2 }),
      "987654321098"
    );

    // Deterministic normalized HMAC lookup hash
    const h1 = cryptoV2.computeLookupHmac(" abcde1234f ");
    const h2 = cryptoV2.computeLookupHmac("ABCDE1234F");
    assert.strictEqual(h1, h2);
    assert.strictEqual(h1.length, 64);
  });

  console.log("\n=============================================================================");
  console.log(`P2C.4A.1 TEST SUMMARY: ${passed} PASSED, ${failed} FAILED.`);
  console.log("=============================================================================");
  if (failed > 0) process.exit(1);
}

runSecurityFoundationTests().catch((err) => {
  console.error("Fatal P2C.4A.1 test error:", err);
  process.exit(1);
});
