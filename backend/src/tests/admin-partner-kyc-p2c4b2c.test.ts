// backend/src/tests/admin-partner-kyc-p2c4b2c.test.ts
import assert from "assert";
import {
  AdminPartnerKycService,
  ADMIN_KYC_AUDIT_SAFE_SELECT,
  ADMIN_KYC_PROFILE_DETAIL_SELECT,
  ADMIN_KYC_PROFILE_QUEUE_SELECT,
} from "../services/admin-partner-kyc.service";
import { AdminPartnerKycController } from "../controllers/admin-partner-kyc.controller";
import { adminPartnerKycRouter, adminPartnerKycReadLimiter } from "../routes/admin-partner-kyc.routes";
import { apiRouter } from "../routes";
import { requirePayoutCapability } from "../middleware/payout-auth.middleware";
import { verifyAdminAuthorization } from "../middleware/admin-auth.middleware";
import { PAYOUT_CAPABILITIES, PayoutRbacService } from "../services/payout-rbac.service";
import { PAYOUT_ERROR_CODES } from "../validators/partner-payout.schema";
import { getPrismaClient } from "../config/prisma";

interface MockStoredProfile {
  id: string;
  partner_id: string;
  preferred_method: string;
  account_holder_name: string;
  bank_name: string | null;
  ifsc_code: string | null;
  account_number_encrypted: string | null;
  account_number_last4: string | null;
  account_fingerprint_hash: string | null;
  upi_id_encrypted: string | null;
  upi_id_masked: string | null;
  pan_encrypted: string | null;
  pan_last4: string | null;
  pan_hash: string | null;
  gstin: string | null;
  kyc_status: string;
  bank_verification_status: string;
  verification_provider_ref: string | null;
  verified_at: Date | null;
  verified_by: string | null;
  bank_verified_at: Date | null;
  bank_verified_by: string | null;
  reviewed_at: Date | null;
  reviewed_by: string | null;
  rejection_reason: string | null;
  encryption_key_version: number;
  created_at: Date;
  updated_at: Date;
  partners: {
    id: string;
    user_id: string;
    partner_code: string;
    display_name: string;
    status: string;
    bank_account_details: Record<string, any>;
    contact_email: string;
  } | null;
}

class MockAdminKycDb {
  profiles: MockStoredProfile[] = [];
  auditEvents: any[] = [];
  writeCalls: string[] = [];
  lastQueueArgs: any = null;
  lastDetailArgs: any = null;
  lastAuditArgs: any = null;

  private project(obj: Record<string, any>, select: Record<string, any>): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [key, spec] of Object.entries(select)) {
      if (spec === true) {
        result[key] = obj[key];
      } else if (spec && typeof spec === "object" && spec.select) {
        result[key] = obj[key] ? this.project(obj[key], spec.select) : null;
      }
    }
    return result;
  }

  private matchesWhere(row: any, where: Record<string, any> = {}): boolean {
    for (const [k, v] of Object.entries(where)) {
      if (v !== undefined && row[k] !== v) return false;
    }
    return true;
  }

  createMockPrismaClient() {
    const self = this;

    const recordForbiddenWrite = (op: string) => () => {
      self.writeCalls.push(op);
      throw new Error(`Forbidden write operation inside read-only P2C.4B.2C: ${op}`);
    };

    return {
      partner_payout_profiles: {
        async findMany(args: any) {
          self.lastQueueArgs = args;
          const filtered = self.profiles.filter((p) => self.matchesWhere(p, args?.where));
          const sorted = [...filtered].sort((a, b) => {
            const diff = b.updated_at.getTime() - a.updated_at.getTime();
            if (diff !== 0) return diff;
            return a.id.localeCompare(b.id);
          });
          const skip = args?.skip ?? 0;
          const take = args?.take ?? sorted.length;
          return sorted.slice(skip, skip + take).map((row) => self.project(row, args.select));
        },
        async count(args: any) {
          return self.profiles.filter((p) => self.matchesWhere(p, args?.where)).length;
        },
        async findFirst(args: any) {
          self.lastDetailArgs = args;
          const match = self.profiles.find((p) => self.matchesWhere(p, args?.where));
          return match ? self.project(match, args.select) : null;
        },
        create: recordForbiddenWrite("partner_payout_profiles.create"),
        update: recordForbiddenWrite("partner_payout_profiles.update"),
        upsert: recordForbiddenWrite("partner_payout_profiles.upsert"),
        delete: recordForbiddenWrite("partner_payout_profiles.delete"),
      },
      partner_kyc_audit_logs: {
        async findMany(args: any) {
          self.lastAuditArgs = args;
          const matched = self.auditEvents
            .filter((ev) => self.matchesWhere(ev, args?.where))
            .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
            .slice(0, args?.take ?? 20);
          return matched.map((ev) => self.project(ev, args.select));
        },
        create: recordForbiddenWrite("partner_kyc_audit_logs.create"),
        update: recordForbiddenWrite("partner_kyc_audit_logs.update"),
        delete: recordForbiddenWrite("partner_kyc_audit_logs.delete"),
      },
      audit_logs: {
        create: recordForbiddenWrite("audit_logs.create"),
      },
      $executeRawUnsafe: recordForbiddenWrite("$executeRawUnsafe"),
    };
  }
}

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
    getHeaders: () => headers,
  };
  return res;
}

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  [FAIL] ${name}:`, err?.stack || err);
  }
}

async function main() {
  console.log("=============================================================================");
  console.log("PHASE P2C.4B.2C: ADMIN KYC READ-ONLY QUEUE & DETAIL TESTS (MOCKED DB)");
  console.log("=============================================================================\n");

  const reviewerUserId = "11111111-1111-4111-8111-111111111111";
  const verifierUserId = "22222222-2222-4222-8222-222222222222";
  const bankVerifierUserId = "33333333-3333-4333-8333-333333333333";
  const genericAdminUserId = "44444444-4444-4444-8444-444444444444";
  const partnerUserA = "55555555-5555-4555-8555-555555555555";
  const partnerUserB = "66666666-6666-4666-8666-666666666666";

  const partnerAId = "aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const partnerBId = "bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const profileAId = "cccc1111-cccc-4ccc-8ccc-cccccccccccc";
  const profileBId = "dddd2222-dddd-4ddd-8ddd-dddddddddddd";
  const orphanProfileId = "eeee3333-eeee-4eee-8eee-eeeeeeeeeeee";

  const seedDb = () => {
    const db = new MockAdminKycDb();
    db.profiles.push(
      {
        id: profileAId,
        partner_id: partnerAId,
        preferred_method: "bank_transfer",
        account_holder_name: "Rahul Sen",
        bank_name: "HDFC Bank",
        ifsc_code: "HDFC0001234",
        account_number_encrypted: "aabbccddeeff001122334455:11223344556677889900aabbccddeeff:deadbeef",
        account_number_last4: "5544",
        account_fingerprint_hash: "hmac_acct_secret_fingerprint_a",
        upi_id_encrypted: null,
        upi_id_masked: null,
        pan_encrypted: "00112233445566778899aabb:ffeeddccbbaa99887766554433221100:cafebabe",
        pan_last4: "234F",
        pan_hash: "hmac_pan_secret_fingerprint_a",
        gstin: "27ABCDE1234F1Z5",
        kyc_status: "pending_review",
        bank_verification_status: "pending",
        verification_provider_ref: "prov_ref_123",
        verified_at: null,
        verified_by: verifierUserId,
        bank_verified_at: new Date("2026-12-05T09:00:00Z"),
        bank_verified_by: bankVerifierUserId,
        reviewed_at: new Date("2026-12-05T08:00:00Z"),
        reviewed_by: reviewerUserId,
        rejection_reason: null,
        encryption_key_version: 2,
        created_at: new Date("2026-12-05T07:00:00Z"),
        updated_at: new Date("2026-12-05T10:00:00Z"),
        partners: {
          id: partnerAId,
          user_id: partnerUserA,
          partner_code: "PTR_RAHUL_283",
          display_name: "Rahul Academy",
          status: "active",
          bank_account_details: { rawAccount: "998877665544" },
          contact_email: "rahul@example.com",
        },
      },
      {
        id: profileBId,
        partner_id: partnerBId,
        preferred_method: "upi",
        account_holder_name: "Priya Verma",
        bank_name: null,
        ifsc_code: null,
        account_number_encrypted: null,
        account_number_last4: null,
        account_fingerprint_hash: "hmac_acct_secret_fingerprint_b",
        upi_id_encrypted: "11223344556677889900aabb:00112233445566778899aabbccddeeff:beefcafe",
        upi_id_masked: "pr***@okaxis",
        pan_encrypted: "22334455667788990011aabb:00112233445566778899aabbccddeeff:fadeface",
        pan_last4: "987K",
        pan_hash: "hmac_pan_secret_fingerprint_b",
        gstin: null,
        kyc_status: "verified",
        bank_verification_status: "verified",
        verification_provider_ref: "prov_ref_456",
        verified_at: new Date("2026-12-04T15:00:00Z"),
        verified_by: verifierUserId,
        bank_verified_at: new Date("2026-12-04T15:05:00Z"),
        bank_verified_by: bankVerifierUserId,
        reviewed_at: new Date("2026-12-04T14:00:00Z"),
        reviewed_by: reviewerUserId,
        rejection_reason: null,
        encryption_key_version: 1,
        created_at: new Date("2026-12-04T12:00:00Z"),
        updated_at: new Date("2026-12-04T15:05:00Z"),
        partners: {
          id: partnerBId,
          user_id: partnerUserB,
          partner_code: "PTR_PRIYA_901",
          display_name: "Priya Edu",
          status: "active",
          bank_account_details: { rawUpi: "priya.verma@okaxis" },
          contact_email: "priya@example.com",
        },
      },
      {
        // Simulates mismatched/corrupted partner relation on orphan profile ID
        id: orphanProfileId,
        partner_id: partnerBId,
        preferred_method: "upi",
        account_holder_name: "Cross Tenant Anomalous",
        bank_name: null,
        ifsc_code: null,
        account_number_encrypted: null,
        account_number_last4: null,
        account_fingerprint_hash: "hmac_orphan",
        upi_id_encrypted: "deadbeef",
        upi_id_masked: "or***@upi",
        pan_encrypted: null,
        pan_last4: null,
        pan_hash: null,
        gstin: null,
        kyc_status: "unverified",
        bank_verification_status: "pending",
        verification_provider_ref: null,
        verified_at: null,
        verified_by: null,
        bank_verified_at: null,
        bank_verified_by: null,
        reviewed_at: null,
        reviewed_by: null,
        rejection_reason: null,
        encryption_key_version: 1,
        created_at: new Date("2026-12-03T12:00:00Z"),
        updated_at: new Date("2026-12-03T12:00:00Z"),
        partners: {
          id: partnerAId, // mismatched partners.id !== partner_id!
          user_id: partnerUserA,
          partner_code: "PTR_MISMATCH",
          display_name: "Mismatch",
          status: "active",
          bank_account_details: {},
          contact_email: "mismatch@example.com",
        },
      }
    );

    db.auditEvents.push(
      {
        id: "77777777-7777-4777-8777-777777777771",
        payout_profile_id: profileAId,
        partner_id: partnerAId,
        actor_id: partnerUserA,
        actor_role: "partner",
        action: "PAYOUT_PROFILE_CREATED",
        scope: null,
        from_kyc_status: null,
        to_kyc_status: "pending_review",
        from_bank_status: null,
        to_bank_status: "pending",
        request_id: "req-a-1",
        created_at: new Date("2026-12-05T07:00:00Z"),
      },
      {
        // Same payout_profile_id if malformed, owned by Partner B — composite filter MUST exclude this!
        id: "77777777-7777-4777-8777-777777777772",
        payout_profile_id: profileAId,
        partner_id: partnerBId,
        actor_id: partnerUserB,
        actor_role: "partner",
        action: "CROSS_PARTNER_LEAK_TRAP",
        scope: null,
        from_kyc_status: null,
        to_kyc_status: "verified",
        from_bank_status: null,
        to_bank_status: "verified",
        request_id: "req-trap-b",
        created_at: new Date("2026-12-05T09:30:00Z"),
      }
    );
    return db;
  };

  try {
    await runTest("1. Authorized financial reader (PAYOUT_KYC_VIEW) can access KYC queue cleanly", async () => {
      const db = seedDb();
      const mockPrisma = db.createMockPrismaClient();

      PayoutRbacService.setMockStoreOverride(true);
      PayoutRbacService.setMockUserAuthorization(reviewerUserId, { roles: ["financial_reviewer"] });

      try {
        const chain = requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW);
        const capGuard = chain[chain.length - 1] as any;

        const req: any = {
          user: { id: reviewerUserId, role: "admin" },
          query: { kycStatus: "pending_review", page: "1", limit: "10" },
        };
        const res = makeMockRes();
        let nextCalled = false;
        await capGuard(req, res, () => {
          nextCalled = true;
        });
        assert.strictEqual(nextCalled, true);

        await AdminPartnerKycController.listKycQueue(req, res, { prismaClient: mockPrisma });
        assert.strictEqual(res.getStatus(), 200);
        const data = res.getBody().data;
        assert.strictEqual(data.items.length, 1);
        assert.strictEqual(data.items[0].profileId, profileAId);
        assert.strictEqual(data.items[0].partner.partnerCode, "PTR_RAHUL_283");
        assert.strictEqual(data.items[0].kycStatus, "pending_review");
        assert.strictEqual(data.pagination.total, 1);
      } finally {
        PayoutRbacService.setMockStoreOverride(false);
      }
    });

    await runTest("2. Generic Admin without PAYOUT_KYC_VIEW is denied (403 INSUFFICIENT_PAYOUT_PERMISSION)", async () => {
      PayoutRbacService.setMockStoreOverride(true);
      try {
        const chain = requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW);
        const capGuard = chain[chain.length - 1] as any;
        const req: any = { user: { id: genericAdminUserId, role: "admin" }, query: {} };
        const res = makeMockRes();
        let nextCalled = false;
        await capGuard(req, res, () => {
          nextCalled = true;
        });
        assert.strictEqual(nextCalled, false);
        assert.strictEqual(res.getStatus(), 403);
        assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);

        // Even controller defense-in-depth rejects direct call without PAYOUT_READ
        const directRes = makeMockRes();
        await AdminPartnerKycController.listKycQueue(
          { user: { id: genericAdminUserId, role: "admin" }, payoutAuth: { userId: genericAdminUserId, roles: [], capabilities: [] }, query: {} } as any,
          directRes
        );
        assert.strictEqual(directRes.getStatus(), 403);
        assert.strictEqual(directRes.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
      } finally {
        PayoutRbacService.setMockStoreOverride(false);
      }
    });

    await runTest("3. Partner / Expert roles cannot access Admin KYC endpoints (403)", async () => {
      for (const nonAdminRole of ["partner", "expert", "student"]) {
        const res = makeMockRes();
        let passedAdmin = false;
        await verifyAdminAuthorization(
          { user: { id: partnerUserA, role: nonAdminRole } } as any,
          res,
          () => {
            passedAdmin = true;
          }
        );
        assert.strictEqual(passedAdmin, false);
        assert.strictEqual(res.getStatus(), 403);
      }
    });

    await runTest("4. Missing authentication is denied (401)", async () => {
      const res = makeMockRes();
      let nextCalled = false;
      await verifyAdminAuthorization({} as any, res, () => {
        nextCalled = true;
      });
      assert.strictEqual(nextCalled, false);
      assert.strictEqual(res.getStatus(), 401);

      const chain = requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW);
      const capGuard = chain[chain.length - 1] as any;
      const resGuard = makeMockRes();
      await capGuard({} as any, resGuard, () => {
        nextCalled = true;
      });
      assert.strictEqual(nextCalled, false);
      assert.strictEqual(resGuard.getStatus(), 401);
    });

    await runTest("5. RBAC database lookup failure fails closed (403 INSUFFICIENT_PAYOUT_PERMISSION)", async () => {
      PayoutRbacService.setMockStoreOverride(false);
      const prisma: any = getPrismaClient();
      const origAdminFind = prisma.admin_profiles.findFirst;
      prisma.admin_profiles.findFirst = async () => {
        throw new Error("Simulated PostgreSQL RBAC lookup timeout");
      };

      try {
        const chain = requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW);
        const capGuard = chain[chain.length - 1] as any;
        const res = makeMockRes();
        let nextCalled = false;
        await capGuard({ user: { id: reviewerUserId, role: "admin" } } as any, res, () => {
          nextCalled = true;
        });
        assert.strictEqual(nextCalled, false);
        assert.strictEqual(res.getStatus(), 403);
        assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
      } finally {
        prisma.admin_profiles.findFirst = origAdminFind;
      }
    });

    await runTest("6. Queue pagination is bounded and deterministic", async () => {
      const db = seedDb();
      db.profiles = db.profiles.filter((p) => p.id !== orphanProfileId);
      const mockPrisma = db.createMockPrismaClient();

      const resDefault = await AdminPartnerKycService.listKycQueue({ page: 1, limit: 20 }, { prismaClient: mockPrisma });
      assert.strictEqual(resDefault.items.length, 2);
      assert.strictEqual(resDefault.items[0].profileId, profileAId); // updated 10:00Z before 15:05Z prior day
      assert.strictEqual(resDefault.items[1].profileId, profileBId);
      assert.deepStrictEqual(db.lastQueueArgs.orderBy, [{ updated_at: "desc" }, { id: "asc" }]);
      assert.strictEqual(db.lastQueueArgs.take, 20);

      for (const badQuery of [{ limit: "101" }, { limit: "0" }, { page: "0" }, { page: "10001" }]) {
        const resBad = makeMockRes();
        await AdminPartnerKycController.listKycQueue(
          { user: { id: reviewerUserId }, payoutAuth: { userId: reviewerUserId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, query: badQuery } as any,
          resBad,
          { prismaClient: mockPrisma }
        );
        assert.strictEqual(resBad.getStatus(), 400);
        assert.strictEqual(resBad.getBody().code, PAYOUT_ERROR_CODES.VALIDATION_ERROR);
      }
    });

    await runTest("7. Invalid query parameters & arbitrary Prisma filters are rejected (400)", async () => {
      const db = seedDb();
      const mockPrisma = db.createMockPrismaClient();
      const invalidQueries = [
        { sortBy: "pan_encrypted" },
        { where: "{}" },
        { partnerId: partnerAId },
        { reviewedBy: reviewerUserId },
        { kycStatus: "auto_approved_custom" },
        { bankVerificationStatus: "invalid_status" },
        { preferredMethod: "crypto" },
      ];

      for (const q of invalidQueries) {
        const res = makeMockRes();
        await AdminPartnerKycController.listKycQueue(
          { user: { id: reviewerUserId }, payoutAuth: { userId: reviewerUserId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, query: q } as any,
          res,
          { prismaClient: mockPrisma }
        );
        assert.strictEqual(res.getStatus(), 400);
        assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.VALIDATION_ERROR);
      }
    });

    await runTest("8. Invalid profileId param is rejected safely (400 VALIDATION_ERROR)", async () => {
      const db = seedDb();
      const mockPrisma = db.createMockPrismaClient();

      for (const badId of ["not-a-uuid", "12345", "SELECT-star-bad-uuid"]) {
        const res = makeMockRes();
        await AdminPartnerKycController.getKycDetail(
          { user: { id: reviewerUserId }, payoutAuth: { userId: reviewerUserId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, params: { profileId: badId } } as any,
          res,
          { prismaClient: mockPrisma }
        );
        assert.strictEqual(res.getStatus(), 400);
        assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.VALIDATION_ERROR);
        assert.ok(!JSON.stringify(res.getBody()).includes(badId));
      }
    });

    await runTest("9. Detail uses explicit allowlisted Prisma selects & returns safe fields", async () => {
      const db = seedDb();
      const mockPrisma = db.createMockPrismaClient();

      const detail = await AdminPartnerKycService.getKycDetail(profileAId, { prismaClient: mockPrisma });
      assert.strictEqual(detail.profileId, profileAId);
      assert.strictEqual(detail.maskedDestination, "XXXX5544");
      assert.strictEqual(detail.ifscMasked, "HDFCXXXX234");
      assert.strictEqual(detail.panMasked, "XXXXXX234F");
      assert.strictEqual(detail.hasPanOnFile, true);
      assert.strictEqual(detail.hasGstin, true);
      assert.strictEqual(detail.reviewedAt, "2026-12-05T08:00:00.000Z");
      assert.strictEqual(detail.bankVerifiedAt, "2026-12-05T09:00:00.000Z");
      assert.strictEqual(detail.recentAuditEvents.length, 1);
      assert.strictEqual(detail.recentAuditEvents[0].action, "PAYOUT_PROFILE_CREATED");
    });

    await runTest("10. Missing profile returns uniform 404 PAYOUT_PROFILE_NOT_FOUND", async () => {
      const db = seedDb();
      const mockPrisma = db.createMockPrismaClient();

      const res = makeMockRes();
      await AdminPartnerKycController.getKycDetail(
        {
          user: { id: reviewerUserId },
          payoutAuth: { userId: reviewerUserId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] },
          params: { profileId: "99999999-9999-4999-8999-999999999999" },
        } as any,
        res,
        { prismaClient: mockPrisma }
      );
      assert.strictEqual(res.getStatus(), 404);
      assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.PAYOUT_PROFILE_NOT_FOUND);
    });

    await runTest("11. Cross-Partner data cannot leak through profile or audit lookup", async () => {
      const db = seedDb();
      const mockPrisma = db.createMockPrismaClient();

      // Mismatched partners.id vs partner_id yields uniform 404 without disclosing peer owner
      const resOrphan = makeMockRes();
      await AdminPartnerKycController.getKycDetail(
        {
          user: { id: reviewerUserId },
          payoutAuth: { userId: reviewerUserId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] },
          params: { profileId: orphanProfileId },
        } as any,
        resOrphan,
        { prismaClient: mockPrisma }
      );
      assert.strictEqual(resOrphan.getStatus(), 404);
      assert.strictEqual(resOrphan.getBody().code, PAYOUT_ERROR_CODES.PAYOUT_PROFILE_NOT_FOUND);

      // Composite audit predicate excludes same-profile-id trap row belonging to Partner B
      const detailA = await AdminPartnerKycService.getKycDetail(profileAId, { prismaClient: mockPrisma });
      assert.deepStrictEqual(db.lastAuditArgs.where, {
        payout_profile_id: profileAId,
        partner_id: partnerAId,
      });
      assert.ok(detailA.recentAuditEvents.every((ev) => ev.action !== "CROSS_PARTNER_LEAK_TRAP"));
    });

    await runTest("12 & 13 & 14. Zero ciphertexts, hashes, key metadata, embedded-PAN GSTIN, or operator UUIDs leaked", async () => {
      const forbiddenSelectFields = [
        "account_number_encrypted",
        "upi_id_encrypted",
        "pan_encrypted",
        "pan_hash",
        "account_fingerprint_hash",
        "encryption_key_version",
        "verified_by",
        "bank_verified_by",
        "reviewed_by",
      ];
      for (const f of forbiddenSelectFields) {
        assert.strictEqual(f in ADMIN_KYC_PROFILE_QUEUE_SELECT, false, `Queue select must exclude ${f}`);
        assert.strictEqual(f in ADMIN_KYC_PROFILE_DETAIL_SELECT, false, `Detail select must exclude ${f}`);
      }
      assert.strictEqual("actor_id" in ADMIN_KYC_AUDIT_SAFE_SELECT, false);
      assert.strictEqual("bank_account_details" in ADMIN_KYC_PROFILE_QUEUE_SELECT.partners.select, false);
      assert.strictEqual("user_id" in ADMIN_KYC_PROFILE_QUEUE_SELECT.partners.select, false);

      const db = seedDb();
      db.profiles = db.profiles.filter((p) => p.id !== orphanProfileId);
      const mockPrisma = db.createMockPrismaClient();

      const queue = await AdminPartnerKycService.listKycQueue({ page: 1, limit: 20 }, { prismaClient: mockPrisma });
      const detail = await AdminPartnerKycService.getKycDetail(profileAId, { prismaClient: mockPrisma });
      const combinedJson = JSON.stringify({ queue, detail });

      for (const secretOrUuid of [
        "cafebabe",
        "deadbeef",
        "beefcafe",
        "hmac_acct_secret_fingerprint_a",
        "hmac_pan_secret_fingerprint_a",
        "27ABCDE1234F1Z5",
        "27XXXXXXXXXX1Z5",
        "HDFC0001234",
        "prov_ref_123",
        "ABCDE1234F",
        "encryption_key_version",
        "verified_by",
        "verifiedBy",
        "bank_verified_by",
        "bankVerifiedBy",
        "reviewed_by",
        "reviewedBy",
        reviewerUserId,
        verifierUserId,
        bankVerifierUserId,
        partnerUserA,
        partnerUserB,
        partnerAId,
        partnerBId,
        "998877665544",
        "priya.verma@okaxis",
      ]) {
        assert.ok(!combinedJson.includes(secretOrUuid), `Forbidden value leaked in DTO: ${secretOrUuid}`);
      }
    });

    await runTest("15 & 16. GET endpoints perform ZERO profile mutations and ZERO audit/verification writes", async () => {
      const db = seedDb();
      db.profiles = db.profiles.filter((p) => p.id !== orphanProfileId);
      const mockPrisma = db.createMockPrismaClient();

      const resQ = makeMockRes();
      await AdminPartnerKycController.listKycQueue(
        { user: { id: reviewerUserId }, payoutAuth: { userId: reviewerUserId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, query: {} } as any,
        resQ,
        { prismaClient: mockPrisma }
      );
      assert.strictEqual(resQ.getStatus(), 200);

      const resD = makeMockRes();
      await AdminPartnerKycController.getKycDetail(
        { user: { id: reviewerUserId }, payoutAuth: { userId: reviewerUserId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, params: { profileId: profileAId } } as any,
        resD,
        { prismaClient: mockPrisma }
      );
      assert.strictEqual(resD.getStatus(), 200);

      assert.strictEqual(db.writeCalls.length, 0);
      assert.strictEqual(db.auditEvents.length, 2);
    });

    await runTest("17. Sensitive response no-store headers, Postgres rate limiter, & read-only route wiring verified", async () => {
      const db = seedDb();
      const mockPrisma = db.createMockPrismaClient();

      const resQ = makeMockRes();
      await AdminPartnerKycController.listKycQueue(
        { user: { id: reviewerUserId }, payoutAuth: { userId: reviewerUserId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, query: {} } as any,
        resQ,
        { prismaClient: mockPrisma }
      );
      assert.strictEqual(resQ.getHeader("cache-control"), "no-store, no-cache, must-revalidate, private");
      assert.strictEqual(resQ.getHeader("pragma"), "no-cache");
      assert.strictEqual(resQ.getHeader("expires"), "0");

      const resD = makeMockRes();
      await AdminPartnerKycController.getKycDetail(
        { user: { id: reviewerUserId }, payoutAuth: { userId: reviewerUserId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, params: { profileId: profileAId } } as any,
        resD,
        { prismaClient: mockPrisma }
      );
      assert.strictEqual(resD.getHeader("cache-control"), "no-store, no-cache, must-revalidate, private");
      assert.strictEqual(resD.getHeader("pragma"), "no-cache");
      assert.strictEqual(resD.getHeader("expires"), "0");

      // Router exposes strictly GET / and GET /:profileId (zero POST/PUT/PATCH/DELETE mutations)
      const routes = (adminPartnerKycRouter.stack || [])
        .filter((l: any) => l.route)
        .map((l: any) => ({
          path: l.route.path,
          methods: Object.keys(l.route.methods).filter((m) => l.route.methods[m]),
        }));
      assert.strictEqual(routes.length, 2);
      assert.ok(routes.every((r: any) => r.methods.length === 1 && r.methods[0] === "get"));
      assert.ok(routes.some((r: any) => r.path === "/"));
      assert.ok(routes.some((r: any) => r.path === "/:profileId"));

      // Rate limiter uses PostgreSQL store
      assert.strictEqual(adminPartnerKycReadLimiter.storeKind, "postgres");

      // Mount order in apiRouter places /admin/partners/kyc BEFORE /admin/partners (prevents /:id collision)
      const mountLayers = (apiRouter.stack || []).map((l: any) => String(l.regexp || ""));
      const kycMountIdx = mountLayers.findIndex((s: string) => s.includes("partners") && s.includes("kyc"));
      const genericPartnerMountIdx = mountLayers.findIndex(
        (s: string) => s.includes("partners") && !s.includes("kyc")
      );
      assert.ok(kycMountIdx >= 0 && genericPartnerMountIdx >= 0 && kycMountIdx < genericPartnerMountIdx);
    });
  } finally {
    PayoutRbacService.setMockStoreOverride(false);
  }

  console.log("\n=============================================================================");
  console.log(`P2C.4B.2C ADMIN KYC READ-ONLY TEST SUMMARY: ${passed} PASSED, ${failed} FAILED.`);
  console.log("=============================================================================");
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Fatal P2C.4B.2C test error:", err);
  process.exit(1);
});
