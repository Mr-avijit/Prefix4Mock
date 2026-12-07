// backend/src/tests/admin-partner-kyc-p2c4b2d.test.ts
import assert from "assert";
import {
  AdminPartnerKycService,
  ADMIN_KYC_AUDIT_SAFE_SELECT,
  ADMIN_KYC_PROFILE_DETAIL_SELECT,
  ADMIN_KYC_PROFILE_QUEUE_SELECT,
} from "../services/admin-partner-kyc.service";
import { AdminPartnerKycController } from "../controllers/admin-partner-kyc.controller";
import { requirePayoutCapability } from "../middleware/payout-auth.middleware";
import { PAYOUT_CAPABILITIES, PayoutRbacService } from "../services/payout-rbac.service";
import { PAYOUT_ERROR_CODES } from "../validators/partner-payout.schema";
import { createRateLimiter } from "../middleware/rate-limit.middleware";
import { getPrismaClient } from "../config/prisma";

function makeMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = null;
  const res: any = {
    statusCode: 200,
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = String(v);
      return res;
    },
    getHeader(k: string) {
      return headers[k.toLowerCase()];
    },
    status(code: number) {
      statusCode = code;
      res.statusCode = code;
      return res;
    },
    json(payload: any) {
      body = payload;
      return res;
    },
    getStatus: () => statusCode,
    getBody: () => body,
  };
  return res;
}

class HardeningMockDb {
  rows: any[] = [];
  audits: any[] = [];
  writes: string[] = [];
  countWheres: any[] = [];
  findManyWheres: any[] = [];

  private pick(obj: any, select: Record<string, any>): any {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(select)) {
      if (v === true) out[k] = obj[k];
      else if (v && typeof v === "object" && v.select) {
        out[k] = obj[k] ? this.pick(obj[k], v.select) : null;
      }
    }
    return out;
  }

  private match(row: any, where: Record<string, any> = {}): boolean {
    for (const [k, v] of Object.entries(where)) {
      if (v !== undefined && row[k] !== v) return false;
    }
    return true;
  }

  client() {
    const self = this;
    const blockWrite = (op: string) => () => {
      self.writes.push(op);
      throw new Error(`Unexpected mutation: ${op}`);
    };
    return {
      partner_payout_profiles: {
        async findMany(args: any) {
          self.findManyWheres.push(args?.where ?? {});
          return self.rows
            .filter((r) => self.match(r, args?.where))
            .slice(args?.skip ?? 0, (args?.skip ?? 0) + (args?.take ?? 20))
            .map((r) => self.pick(r, args.select));
        },
        async count(args: any) {
          self.countWheres.push(args?.where ?? {});
          return self.rows.filter((r) => self.match(r, args?.where)).length;
        },
        async findFirst(args: any) {
          const hit = self.rows.find((r) => self.match(r, args?.where));
          return hit ? self.pick(hit, args.select) : null;
        },
        create: blockWrite("partner_payout_profiles.create"),
        update: blockWrite("partner_payout_profiles.update"),
        delete: blockWrite("partner_payout_profiles.delete"),
      },
      partner_kyc_audit_logs: {
        async findMany(args: any) {
          return self.audits
            .filter((a) => self.match(a, args?.where))
            .slice(0, args?.take ?? 20)
            .map((a) => self.pick(a, args.select));
        },
        create: blockWrite("partner_kyc_audit_logs.create"),
      },
      audit_logs: {
        create: blockWrite("audit_logs.create"),
      },
    };
  }
}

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

async function run() {
  console.log("=============================================================================");
  console.log("PHASE P2C.4B.2D: DATA MINIMIZATION & SECURITY HARDENING TESTS (MOCKED DB)");
  console.log("=============================================================================\n");

  const partnerId = "11111111-1111-4111-8111-111111111111";
  const partnerUserId = "22222222-2222-4222-8222-222222222222";
  const profileId = "33333333-3333-4333-8333-333333333333";
  const peerPartnerId = "44444444-4444-4444-8444-444444444444";
  const mismatchProfileId = "55555555-5555-4555-8555-555555555555";
  const reviewerId = "66666666-6666-4666-8666-666666666666";
  const approverId = "77777777-7777-4777-8777-777777777777";
  const bankVerifierId = "88888888-8888-4888-8888-888888888888";

  const makeSeed = () => {
    const db = new HardeningMockDb();
    db.rows.push({
      id: profileId,
      partner_id: partnerId,
      preferred_method: "bank_transfer",
      account_holder_name: "Rahul Sen",
      bank_name: "HDFC Bank",
      ifsc_code: "HDFC0001234",
      account_number_encrypted: "11223344556677889900aabb:ccddeeff001122334455667788990011:abcdef01",
      account_number_last4: "5544",
      account_fingerprint_hash: "hmac_secret_bank_fp_001",
      upi_id_encrypted: "00112233445566778899aabb:ccddeeff001122334455667788990011:deadbeef",
      upi_id_masked: "ra***@okicici",
      pan_encrypted: "ffeeddccbbaa998877665544:ccddeeff001122334455667788990011:12345678",
      pan_last4: "678L",
      pan_hash: "hmac_secret_pan_001",
      gstin: "27PQRST5678L1Z5",
      kyc_status: "rejected",
      bank_verification_status: "failed",
      verification_provider_ref: "rzp_fa_99887766",
      verified_at: null,
      verified_by: approverId,
      bank_verified_at: new Date("2026-12-06T09:00:00Z"),
      bank_verified_by: bankVerifierId,
      reviewed_at: new Date("2026-12-06T08:00:00Z"),
      reviewed_by: reviewerId,
      rejection_reason: "PrismaClientKnownRequestError at postgres://db.secret:5432/postgres pan=PQRST5678L",
      encryption_key_version: 2,
      created_at: new Date("2026-12-06T07:00:00Z"),
      updated_at: new Date("2026-12-06T10:00:00Z"),
      partners: {
        id: partnerId,
        user_id: partnerUserId,
        partner_code: "PTR_HARDEN_01",
        display_name: "Hardened Partner",
        status: "active",
      },
    });
    db.audits.push({
      id: "99999999-9999-4999-8999-999999999991",
      payout_profile_id: profileId,
      partner_id: partnerId,
      actor_id: reviewerId,
      actor_role: "partner",
      action: "PAYOUT_PROFILE_CREATED",
      scope: null,
      from_kyc_status: null,
      to_kyc_status: "pending_review",
      from_bank_status: null,
      to_bank_status: "pending",
      request_id: "eyJhbGciOiJIUzI1NiJ9.secretpayload.sig",
      metadata: { leakedSecretKey: "SHOULD_NEVER_RETURN", before: { pan: "PQRST5678L" } },
      created_at: new Date("2026-12-06T07:00:00Z"),
    });
    return db;
  };

  await test("1. Queue DTO excludes unnecessary sensitive banking, identity & UUID fields", async () => {
    for (const removedFromQueue of [
      "account_holder_name",
      "bank_name",
      "ifsc_code",
      "pan_last4",
      "gstin",
      "verification_provider_ref",
      "rejection_reason",
      "verified_by",
      "bank_verified_by",
      "reviewed_by",
    ]) {
      assert.strictEqual(removedFromQueue in ADMIN_KYC_PROFILE_QUEUE_SELECT, false, `Queue select leaked ${removedFromQueue}`);
    }

    const db = makeSeed();
    const q = await AdminPartnerKycService.listKycQueue({ page: 1, limit: 20 }, { prismaClient: db.client() });
    assert.strictEqual(q.items.length, 1);
    const item: any = q.items[0];
    assert.deepStrictEqual(Object.keys(item).sort(), [
      "bankVerificationStatus",
      "bankVerifiedAt",
      "createdAt",
      "kycStatus",
      "maskedDestination",
      "partner",
      "preferredMethod",
      "profileId",
      "reviewedAt",
      "updatedAt",
      "verifiedAt",
    ]);
    assert.deepStrictEqual(Object.keys(item.partner).sort(), ["displayName", "partnerCode", "status"]);
    assert.strictEqual(item.maskedDestination, "XXXX5544");
    assert.strictEqual("accountHolderName" in item, false);
    assert.strictEqual("bankName" in item, false);
    assert.strictEqual("ifscCode" in item, false);
    assert.strictEqual("panMasked" in item, false);
    assert.strictEqual("gstinMasked" in item, false);
    assert.strictEqual("partnerId" in item.partner, false);
  });

  await test("2, 4 & 5. Detail DTO excludes provider refs, raw GSTIN/IFSC, redundant last4, & scrubs internal error diagnostics", async () => {
    assert.strictEqual("verification_provider_ref" in ADMIN_KYC_PROFILE_DETAIL_SELECT, false);

    const db = makeSeed();
    const detail: any = await AdminPartnerKycService.getKycDetail(profileId, { prismaClient: db.client() });
    assert.strictEqual("verificationProviderRef" in detail, false);
    assert.strictEqual("gstinMasked" in detail, false);
    assert.strictEqual("ifscCode" in detail, false);
    assert.strictEqual("panLast4" in detail, false);
    assert.strictEqual("accountNumberLast4" in detail, false);
    assert.strictEqual("partnerId" in detail.partner, false);
    assert.strictEqual(detail.ifscMasked, "HDFCXXXX234");
    assert.strictEqual(detail.panMasked, "XXXXXX678L");
    assert.strictEqual(detail.hasPanOnFile, true);
    assert.strictEqual(detail.hasGstin, true);
    assert.strictEqual(detail.hasRejectionReason, true);
    assert.strictEqual(detail.rejectionReason, "Rejection details withheld (internal diagnostic text scrubbed).");

    const serialized = JSON.stringify(detail);
    assert.ok(!serialized.includes("rzp_fa_99887766"));
    assert.ok(!serialized.includes("PrismaClientKnownRequestError"));
    assert.ok(!serialized.includes("db.secret"));
    assert.ok(!serialized.includes("HDFC0001234"));
    assert.ok(!serialized.includes("27PQRST5678L1Z5"));
    assert.ok(!serialized.includes("PQRST5678L"));
  });

  await test("3. recentAuditEvents never forwards unrestricted metadata & strips JWT/secret requestIds", async () => {
    assert.strictEqual("metadata" in ADMIN_KYC_AUDIT_SAFE_SELECT, false);
    assert.strictEqual("actor_id" in ADMIN_KYC_AUDIT_SAFE_SELECT, false);
    assert.strictEqual("ip_address" in ADMIN_KYC_AUDIT_SAFE_SELECT, false);

    const db = makeSeed();
    const detail = await AdminPartnerKycService.getKycDetail(profileId, { prismaClient: db.client() });
    assert.strictEqual(detail.recentAuditEvents.length, 1);
    const ev: any = detail.recentAuditEvents[0];
    assert.strictEqual("metadata" in ev, false);
    assert.ok(!JSON.stringify(ev).includes("leakedSecretKey"));
    // Malicious JWT placed inside x-request-id MUST be withheld -> null
    assert.strictEqual(ev.requestId, null);
    assert.ok(!JSON.stringify(detail).includes("eyJhbGciOiJIUzI1NiJ9"));
  });

  await test("6, 7, 8 & 9. Zero GSTIN/PAN, bank/UPI, ciphertext/HMAC/key, or internal actor UUID leakage", async () => {
    const db = makeSeed();
    const q = await AdminPartnerKycService.listKycQueue({ page: 1, limit: 20 }, { prismaClient: db.client() });
    const d = await AdminPartnerKycService.getKycDetail(profileId, { prismaClient: db.client() });
    const json = JSON.stringify({ q, d });

    for (const forbidden of [
      "27PQRST5678L1Z5",
      "27XXXXXXXXXX1Z5",
      "PQRST5678L",
      "abcdef01",
      "deadbeef",
      "12345678",
      "hmac_secret_bank_fp_001",
      "hmac_secret_pan_001",
      "encryption_key_version",
      reviewerId,
      approverId,
      bankVerifierId,
      partnerUserId,
      partnerId,
      peerPartnerId,
    ]) {
      assert.ok(!json.includes(forbidden), `Forbidden secret/identifier present: ${forbidden}`);
    }
  });

  await test("10. Cross-Partner detail access returns uniform 404 without peer disclosure", async () => {
    const db = makeSeed();
    db.rows.push({
      ...db.rows[0],
      id: mismatchProfileId,
      partner_id: peerPartnerId,
      partners: { id: partnerId, user_id: partnerUserId, partner_code: "MISMATCH", display_name: "M", status: "active" },
    });

    const res = makeMockRes();
    await AdminPartnerKycController.getKycDetail(
      { user: { id: reviewerId }, payoutAuth: { userId: reviewerId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, params: { profileId: mismatchProfileId } } as any,
      res,
      { prismaClient: db.client() }
    );
    assert.strictEqual(res.getStatus(), 404);
    assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.PAYOUT_PROFILE_NOT_FOUND);
    assert.ok(!JSON.stringify(res.getBody()).includes(peerPartnerId));
  });

  await test("11 & 12. Invalid/deep-offset pagination rejected & count/findMany filters stay identical", async () => {
    const db = makeSeed();
    // High page * limit exceeding offset cap 5000 must fail 400 (prevents avoidable deep OFFSET scans)
    for (const bad of [
      { page: "251", limit: "20" },
      { page: "100", limit: "100" }, // offset 9900 > 5000
      { page: "0", limit: "20" },
      { page: "1", limit: "101" },
    ]) {
      const resBad = makeMockRes();
      await AdminPartnerKycController.listKycQueue(
        { user: { id: reviewerId }, payoutAuth: { userId: reviewerId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, query: bad } as any,
        resBad,
        { prismaClient: db.client() }
      );
      assert.strictEqual(resBad.getStatus(), 400);
      assert.strictEqual(resBad.getBody().code, PAYOUT_ERROR_CODES.VALIDATION_ERROR);
    }

    await AdminPartnerKycService.listKycQueue(
      { page: 1, limit: 20, kycStatus: "rejected", bankVerificationStatus: "failed", preferredMethod: "bank_transfer" },
      { prismaClient: db.client() }
    );
    assert.deepStrictEqual(db.findManyWheres[0], db.countWheres[0]);
  });

  await test("13 & 14 & Rate-Limit Fail-Closed. Missing PAYOUT_READ, RBAC DB failure, & RateLimit store failure all fail closed", async () => {
    PayoutRbacService.setMockStoreOverride(true);
    try {
      const guard = requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW).slice(-1)[0] as any;
      const resNoCap = makeMockRes();
      let next = false;
      await guard({ user: { id: reviewerId, role: "admin" } } as any, resNoCap, () => {
        next = true;
      });
      assert.strictEqual(next, false);
      assert.strictEqual(resNoCap.getStatus(), 403);
      assert.strictEqual(resNoCap.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
    } finally {
      PayoutRbacService.setMockStoreOverride(false);
    }

    // RBAC DB failure -> 403 fail closed
    const prisma: any = getPrismaClient();
    const orig = prisma.admin_profiles.findFirst;
    prisma.admin_profiles.findFirst = async () => {
      throw new Error("DB connection lost");
    };
    try {
      const guard = requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW).slice(-1)[0] as any;
      const resErr = makeMockRes();
      let next = false;
      await guard({ user: { id: reviewerId, role: "admin" } } as any, resErr, () => {
        next = true;
      });
      assert.strictEqual(next, false);
      assert.strictEqual(resErr.getStatus(), 403);
    } finally {
      prisma.admin_profiles.findFirst = orig;
    }

    // Rate-limit store failure MUST fail closed (503) and never silently allow bypass
    const brokenLimiter = createRateLimiter({
      namespace: "admin_partner_kyc_read_test",
      maxRequests: 60,
      windowMs: 60000,
      store: {
        kind: "custom",
        async consume() {
          throw new Error("Postgres rate limit advisory lock timeout");
        },
      },
    });
    const resRl = makeMockRes();
    let rlNext = false;
    await brokenLimiter.middleware({ user: { id: reviewerId }, socket: { remoteAddress: "127.0.0.1" }, headers: {} } as any, resRl, () => {
      rlNext = true;
    });
    assert.strictEqual(rlNext, false);
    assert.strictEqual(resRl.getStatus(), 503);
    assert.strictEqual(resRl.getBody().code, PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED);
  });

  await test("15, 16 & 17. No-store headers present & ZERO DB mutations or audit creations in GET endpoints", async () => {
    const db = makeSeed();
    const resQ = makeMockRes();
    await AdminPartnerKycController.listKycQueue(
      { user: { id: reviewerId }, payoutAuth: { userId: reviewerId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, query: {} } as any,
      resQ,
      { prismaClient: db.client() }
    );
    const resD = makeMockRes();
    await AdminPartnerKycController.getKycDetail(
      { user: { id: reviewerId }, payoutAuth: { userId: reviewerId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, params: { profileId } } as any,
      resD,
      { prismaClient: db.client() }
    );

    for (const r of [resQ, resD]) {
      assert.strictEqual(r.getStatus(), 200);
      assert.strictEqual(r.getHeader("cache-control"), "no-store, no-cache, must-revalidate, private");
      assert.strictEqual(r.getHeader("pragma"), "no-cache");
      assert.strictEqual(r.getHeader("expires"), "0");
    }
    assert.strictEqual(db.writes.length, 0);
    assert.strictEqual(db.audits.length, 1);
  });

  console.log("\n=============================================================================");
  console.log(`P2C.4B.2D HARDENING TEST SUMMARY: ${passed} PASSED, ${failed} FAILED.`);
  console.log("=============================================================================");
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("Fatal P2C.4B.2D test error:", err);
  process.exit(1);
});
