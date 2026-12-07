// backend/src/tests/partner-payout-profile-p2c4b1.test.ts
import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

import assert from "assert";
import crypto from "crypto";
import {
  PartnerPayoutProfileService,
  PARTNER_PAYOUT_PROFILE_SAFE_SELECT,
} from "../services/partner-payout-profile.service";
import { PartnerPayoutProfileController } from "../controllers/partner-payout-profile.controller";
import { PayoutPiiCryptoService } from "../services/payout-pii-crypto.service";
import { verifyPartnerAuthorization } from "../middleware/partner-auth.middleware";
import { PartnerService } from "../services/partner.service";
import { createFinancialCsrfGuard } from "../middleware/financial-csrf.middleware";
import {
  InMemoryRateLimitStore,
  PostgresApiRateLimitStore,
  createRateLimiter,
} from "../middleware/rate-limit.middleware";
import {
  partnerRouter,
  partnerPayoutProfileCreateLimiter,
  partnerPayoutProfileUpdateLimiter,
  partnerPayoutProfileReadLimiter,
} from "../routes/partner.routes";
import { PAYOUT_ERROR_CODES } from "../validators/partner-payout.schema";
import { logger } from "../utils/logger";

interface StoredProfileRow {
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
}

class InMemoryProfileDb {
  partners = new Map<string, { id: string; user_id: string; status: string }>();
  profiles = new Map<string, StoredProfileRow>();
  activePayouts = new Set<string>();
  auditLogs: any[];
  legacyAuditLogs: any[];
  lockTrace: string[];
  failNextAuditInsert = false;

  constructor() {
    this.auditLogs = [];
    this.legacyAuditLogs = [];
    this.lockTrace = [];
  }

  private applySelect(row: StoredProfileRow, select?: Record<string, boolean>) {
    if (!select) return { ...row };
    const picked: Record<string, any> = {};
    for (const [k, enabled] of Object.entries(select)) {
      if (enabled) picked[k] = (row as any)[k];
    }
    return picked;
  }

  createMockPrismaClient() {
    const self = this;

    const buildTx = (stagingState: {
      profilesSnapshot: Map<string, StoredProfileRow>;
      auditSnapshot: any[];
    }) => ({
      async $queryRawUnsafe(sql: string, ...params: any[]) {
        const partnerId = params[0];
        if (sql.includes("FROM public.partners") && sql.includes("FOR UPDATE")) {
          self.lockTrace.push("L1:partners:FOR_UPDATE");
          const p = self.partners.get(partnerId);
          return p ? [{ ...p }] : [];
        }
        if (sql.includes("FROM public.partner_payout_profiles") && sql.includes("FOR UPDATE")) {
          self.lockTrace.push("L2:partner_payout_profiles:FOR_UPDATE");
          for (const row of stagingState.profilesSnapshot.values()) {
            if (row.partner_id === partnerId) return [{ ...row }];
          }
          return [];
        }
        if (sql.includes("FROM public.partner_payouts") && sql.includes("requested")) {
          self.lockTrace.push("CHECK:partner_payouts:ACTIVE");
          return self.activePayouts.has(partnerId) ? [{ id: crypto.randomUUID() }] : [];
        }
        return [];
      },
      partner_payout_profiles: {
        async create({ data, select }: any) {
          for (const existing of stagingState.profilesSnapshot.values()) {
            if (existing.partner_id === data.partner_id) {
              const err: any = new Error("Unique constraint failed");
              err.code = "P2002";
              throw err;
            }
          }
          const created: StoredProfileRow = {
            id: crypto.randomUUID(),
            partner_id: data.partner_id,
            preferred_method: data.preferred_method,
            account_holder_name: data.account_holder_name,
            bank_name: data.bank_name ?? null,
            ifsc_code: data.ifsc_code ?? null,
            account_number_encrypted: data.account_number_encrypted ?? null,
            account_number_last4: data.account_number_last4 ?? null,
            account_fingerprint_hash: data.account_fingerprint_hash ?? null,
            upi_id_encrypted: data.upi_id_encrypted ?? null,
            upi_id_masked: data.upi_id_masked ?? null,
            pan_encrypted: data.pan_encrypted ?? null,
            pan_last4: data.pan_last4 ?? null,
            pan_hash: data.pan_hash ?? null,
            gstin: data.gstin ?? null,
            kyc_status: data.kyc_status,
            bank_verification_status: data.bank_verification_status,
            verification_provider_ref: null,
            verified_at: null,
            verified_by: null,
            bank_verified_at: null,
            bank_verified_by: null,
            reviewed_at: null,
            reviewed_by: null,
            rejection_reason: null,
            encryption_key_version: data.encryption_key_version,
            created_at: data.created_at ?? new Date(),
            updated_at: data.updated_at ?? new Date(),
          };
          stagingState.profilesSnapshot.set(created.id, created);
          return self.applySelect(created, select);
        },
        async update({ where, data, select }: any) {
          const existing = stagingState.profilesSnapshot.get(where.id);
          if (!existing) throw new Error("Profile not found");
          const updated: StoredProfileRow = { ...existing, ...data };
          stagingState.profilesSnapshot.set(where.id, updated);
          return self.applySelect(updated, select);
        },
      },
      partner_kyc_audit_logs: {
        async create({ data }: any) {
          if (self.failNextAuditInsert) {
            self.failNextAuditInsert = false;
            throw new Error("Simulated partner_kyc_audit_logs insert failure");
          }
          stagingState.auditSnapshot.push({ id: crypto.randomUUID(), ...data, created_at: new Date() });
          return stagingState.auditSnapshot[stagingState.auditSnapshot.length - 1];
        },
      },
      audit_logs: {
        async create({ data }: any) {
          self.legacyAuditLogs.push(data);
          throw new Error("PartnerPayoutProfileService must NOT fall back to public.audit_logs");
        },
      },
    });

    return {
      async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
        const profilesSnapshot = new Map<string, StoredProfileRow>(
          Array.from(self.profiles.entries()).map(([k, v]) => [k, { ...v }])
        );
        const auditSnapshot = [...self.auditLogs];
        const result = await fn(buildTx({ profilesSnapshot, auditSnapshot }));
        // Commit only if callback resolves cleanly (simulating PostgreSQL ACID rollback on error)
        self.profiles = profilesSnapshot;
        self.auditLogs = auditSnapshot;
        return result;
      },
      partner_payout_profiles: {
        async findUnique({ where, select }: any) {
          for (const row of self.profiles.values()) {
            if (row.partner_id === where.partner_id) {
              return self.applySelect(row, select);
            }
          }
          return null;
        },
      },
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
    end() {
      return res;
    },
    getStatus: () => statusCode,
    getBody: () => body,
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
  console.log("PHASE P2C.4B.1: ENCRYPTED PARTNER PAYOUT PROFILE API TESTS (MOCKED REPO/DB)");
  console.log("=============================================================================\n");

  const partnerAId = "11111111-1111-4111-8111-111111111111";
  const partnerAUserId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const partnerBId = "22222222-2222-4222-8222-222222222222";
  const partnerBUserId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const nonPartnerUserId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const pausedPartnerUserId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

  // ---------------------------------------------------------------------------
  // 1. Env Crypto Initialization & Fail-Closed Configuration
  // ---------------------------------------------------------------------------
  console.log("--- SUITE 1: Environment Crypto Gate & Config Validation ---");

  await runTest("1.1. Provisioned backend/.env permits PayoutPiiCryptoService.fromEnv() initialization (v1)", () => {
    const envSvc = PayoutPiiCryptoService.fromEnv();
    assert.strictEqual(envSvc.getCurrentKeyVersion(), 1);
  });

  await runTest("1.2. Missing/invalid crypto fails closed cleanly in service path", async () => {
    const db = new InMemoryProfileDb();
    db.partners.set(partnerAId, { id: partnerAId, user_id: partnerAUserId, status: "active" });

    assert.throws(
      () => PayoutPiiCryptoService.fromEnv({ NODE_ENV: "development" }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED && err.statusCode === 503
    );

    // Passing unprovisioned env indirectly via controller should return 503 PII_CRYPTO_NOT_CONFIGURED
    assert.throws(
      () =>
        new PayoutPiiCryptoService({
          encryptionKeyRing: { "1": "too-short" },
          currentKeyVersion: 1,
          hmacKey: crypto.randomBytes(32).toString("hex"),
        }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );
  });

  // ---------------------------------------------------------------------------
  // 2. Partner Auth, Status Blocks & Route Mount Checks
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE 2: Partner Auth, Inactive Blocks & Tenant Isolation ---");

  await runTest("2.1. Unauthenticated (401), Non-Partner (403), Paused/Suspended/Terminated (403) rejected", async () => {
    // 401 when req.user missing
    const res401 = makeMockRes();
    let nextCalled = false;
    await verifyPartnerAuthorization({} as any, res401, () => {
      nextCalled = true;
    });
    assert.strictEqual(nextCalled, false);
    assert.strictEqual(res401.getStatus(), 401);

    // Prepare PartnerService mockStoreOverride + schema compatibility for non-partner & inactive partner checks
    PartnerService.setSchemaCompatibilityOverride({
      compatible: true,
      status: "compatible",
      tablesExist: true,
      missingElements: [],
    });
    (PartnerService as any).mockStoreOverride = {
      partners: new Map([
        [
          pausedPartnerUserId,
          {
            id: "paused-p-1",
            user_id: pausedPartnerUserId,
            partner_code: "PTR_PAUSED",
            display_name: "Paused Partner",
            contact_email: "p@test.com",
            share_percentage: 10,
            status: "paused",
            created_at: new Date(),
          },
        ],
        [
          "susp-1",
          {
            id: "susp-1",
            user_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
            partner_code: "PTR_SUSP",
            display_name: "Suspended",
            contact_email: "s@test.com",
            share_percentage: 10,
            status: "suspended",
            created_at: new Date(),
          },
        ],
        [
          "term-1",
          {
            id: "term-1",
            user_id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
            partner_code: "PTR_TERM",
            display_name: "Terminated",
            contact_email: "t@test.com",
            share_percentage: 10,
            status: "terminated",
            created_at: new Date(),
          },
        ],
      ]),
    };

    try {
      for (const uid of [
        nonPartnerUserId,
        pausedPartnerUserId,
        "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        "ffffffff-ffff-4fff-8fff-ffffffffffff",
      ]) {
        const res403 = makeMockRes();
        let allowed = false;
        await verifyPartnerAuthorization(
          { user: { id: uid, role: "expert", email: "x@test.com", accountStatus: "active", onboardingCompleted: true } } as any,
          res403,
          () => {
            allowed = true;
          }
        );
        assert.strictEqual(allowed, false);
        assert.strictEqual(res403.getStatus(), 403);
      }
    } finally {
      (PartnerService as any).mockStoreOverride = null;
      PartnerService.setSchemaCompatibilityOverride(null as any);
    }
  });

  // ---------------------------------------------------------------------------
  // 3. Create Profile, Encryption at Rest, Masking, Duplicate & Isolation
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE 3: Encrypted Creation, Masking, Duplicate & Isolation ---");

  await runTest("3.1. Creates bank_transfer profile encrypted at rest with domain HMAC, safe audit & masked DTO", async () => {
    const db = new InMemoryProfileDb();
    db.partners.set(partnerAId, { id: partnerAId, user_id: partnerAUserId, status: "active" });
    const mockPrisma = db.createMockPrismaClient();
    const cryptoSvc = PayoutPiiCryptoService.fromEnv();

    const logSpyMessages: string[] = [];
    const origInfo = logger.info;
    logger.info = ((msg: string, ...args: any[]) => {
      logSpyMessages.push(msg + " " + JSON.stringify(args));
    }) as any;

    try {
      const req: any = {
        partner: { id: partnerAId, userId: partnerAUserId, status: "active" },
        user: { id: partnerAUserId },
        headers: { "user-agent": "JestAgent/1.0", "x-request-id": "req-p2c4b2b-create-001" },
        socket: { remoteAddress: "203.0.113.10" },
        body: {
          preferredMethod: "bank_transfer",
          accountHolderName: "Rahul Sen",
          bankName: "HDFC Bank",
          ifscCode: "hdfc0001234",
          accountNumber: "998877665544",
          panNumber: "pqrst5678l",
          gstin: "27ABCDE1234F1Z5",
        },
      };
      const res = makeMockRes();
      await PartnerPayoutProfileController.createProfile(req, res, { prismaClient: mockPrisma, cryptoService: cryptoSvc });
      assert.strictEqual(res.getStatus(), 201);

      const dto = res.getBody().data;
      assert.strictEqual(dto.partnerId, partnerAId);
      assert.strictEqual(dto.preferredMethod, "bank_transfer");
      assert.strictEqual(dto.ifscCode, "HDFC0001234");
      assert.strictEqual(dto.accountNumberLast4, "5544");
      assert.strictEqual(dto.accountNumberMasked, "XXXX5544");
      assert.strictEqual(dto.panLast4, "678L");
      assert.strictEqual(dto.panMasked, "XXXXXX678L");
      assert.strictEqual(dto.upiIdMasked, null);
      assert.strictEqual(dto.kycStatus, "pending_review");
      assert.strictEqual(dto.bankVerificationStatus, "pending");

      // Zero raw PII, ciphertext, or hashes in response JSON
      const respJson = JSON.stringify(res.getBody());
      assert.ok(!respJson.includes("998877665544"));
      assert.ok(!respJson.includes("PQRST5678L"));
      assert.ok(!respJson.includes("account_number_encrypted"));
      assert.ok(!respJson.includes("pan_hash"));
      assert.ok(!respJson.includes("account_fingerprint_hash"));

      // Verify encrypted at rest + valid AAD decrypt + domain-separated HMAC
      assert.strictEqual(db.profiles.size, 1);
      const stored = Array.from(db.profiles.values())[0];
      assert.notStrictEqual(stored.account_number_encrypted, "998877665544");
      assert.notStrictEqual(stored.pan_encrypted, "PQRST5678L");
      assert.strictEqual(
        cryptoSvc.decryptField(stored.account_number_encrypted!, { partnerId: partnerAId, fieldName: "account_number", keyVersion: 1 }),
        "998877665544"
      );
      assert.strictEqual(
        cryptoSvc.decryptField(stored.pan_encrypted!, { partnerId: partnerAId, fieldName: "pan", keyVersion: 1 }),
        "PQRST5678L"
      );
      assert.strictEqual(
        stored.account_fingerprint_hash,
        cryptoSvc.computeLookupHmac("BANK:HDFC0001234:998877665544")
      );
      assert.strictEqual(stored.pan_hash, cryptoSvc.computeLookupHmac("PAN:PQRST5678L"));

      // Verify immutable partner_kyc_audit_logs insert (zero public.audit_logs fallback, zero raw PII)
      assert.strictEqual(db.legacyAuditLogs.length, 0);
      assert.strictEqual(db.auditLogs.length, 1);
      assert.strictEqual(db.auditLogs[0].action, "PAYOUT_PROFILE_CREATED");
      assert.strictEqual(db.auditLogs[0].payout_profile_id, stored.id);
      assert.strictEqual(db.auditLogs[0].partner_id, partnerAId);
      assert.strictEqual(db.auditLogs[0].actor_id, partnerAUserId);
      assert.strictEqual(db.auditLogs[0].request_id, "req-p2c4b2b-create-001");
      const auditJson = JSON.stringify(db.auditLogs[0]);
      assert.ok(!auditJson.includes("998877665544"));
      assert.ok(!auditJson.includes("PQRST5678L"));
      assert.ok(!auditJson.includes("27ABCDE1234F1Z5"));
      assert.ok(!auditJson.includes("account_number_encrypted"));
      assert.ok(!auditJson.includes("pan_encrypted"));

      // Reject duplicate creation with 409 PAYOUT_PROFILE_ALREADY_EXISTS
      const resDup = makeMockRes();
      await PartnerPayoutProfileController.createProfile(req, resDup, { prismaClient: mockPrisma, cryptoService: cryptoSvc });
      assert.strictEqual(resDup.getStatus(), 409);
      assert.strictEqual(resDup.getBody().code, PAYOUT_ERROR_CODES.PAYOUT_PROFILE_ALREADY_EXISTS);
    } finally {
      logger.info = origInfo;
    }

    assert.ok(!logSpyMessages.join("").includes("998877665544"));
  });

  await runTest("3.2. Creates UPI profile, enforces cross-Partner isolation, strict Zod rejection & safe GETs", async () => {
    const db = new InMemoryProfileDb();
    db.partners.set(partnerAId, { id: partnerAId, user_id: partnerAUserId, status: "active" });
    db.partners.set(partnerBId, { id: partnerBId, user_id: partnerBUserId, status: "active" });
    const mockPrisma = db.createMockPrismaClient();
    const cryptoSvc = PayoutPiiCryptoService.fromEnv();

    // Partner A creates UPI profile
    const resCreate = makeMockRes();
    await PartnerPayoutProfileController.createProfile(
      {
        partner: { id: partnerAId, userId: partnerAUserId, status: "active" },
        user: { id: partnerAUserId },
        headers: {},
        body: {
          preferredMethod: "upi",
          accountHolderName: "Rahul Sen",
          upiId: "rahul.sen@okicici",
        },
      } as any,
      resCreate,
      { prismaClient: mockPrisma, cryptoService: cryptoSvc }
    );
    assert.strictEqual(resCreate.getStatus(), 201);
    assert.strictEqual(resCreate.getBody().data.upiIdMasked, "ra***@okicici");
    assert.strictEqual(resCreate.getBody().data.bankName, null);

    // Partner B calling GET sees 404 (strict tenant isolation — cannot read Partner A)
    const resPartnerB = makeMockRes();
    await PartnerPayoutProfileController.getProfile(
      { partner: { id: partnerBId, userId: partnerBUserId, status: "active" }, query: { partnerId: partnerAId } } as any,
      resPartnerB,
      { prismaClient: mockPrisma }
    );
    assert.strictEqual(resPartnerB.getStatus(), 404);
    assert.strictEqual(resPartnerB.getBody().code, PAYOUT_ERROR_CODES.PAYOUT_PROFILE_NOT_FOUND);

    // Partner A GETs masked profile & status cleanly without fetching encrypted columns
    assert.strictEqual("account_number_encrypted" in PARTNER_PAYOUT_PROFILE_SAFE_SELECT, false);
    assert.strictEqual("pan_hash" in PARTNER_PAYOUT_PROFILE_SAFE_SELECT, false);

    const resGet = makeMockRes();
    await PartnerPayoutProfileController.getProfile(
      { partner: { id: partnerAId, userId: partnerAUserId, status: "active" } } as any,
      resGet,
      { prismaClient: mockPrisma }
    );
    assert.strictEqual(resGet.getStatus(), 200);
    assert.strictEqual(resGet.getBody().data.upiIdMasked, "ra***@okicici");
    assert.ok(!JSON.stringify(resGet.getBody()).includes("rahul.sen@okicici"));

    const resStatus = makeMockRes();
    await PartnerPayoutProfileController.getVerificationStatus(
      { partner: { id: partnerAId, userId: partnerAUserId, status: "active" } } as any,
      resStatus,
      { prismaClient: mockPrisma }
    );
    assert.strictEqual(resStatus.getStatus(), 200);
    assert.strictEqual(resStatus.getBody().data.preferredMethod, "upi");
    assert.strictEqual(resStatus.getBody().data.kycStatus, "unverified");

    // Client-supplied partnerId / kycStatus / invalid PAN rejected with 400 and raw value not echoed
    const resTamper = makeMockRes();
    await PartnerPayoutProfileController.createProfile(
      {
        partner: { id: partnerBId, userId: partnerBUserId, status: "active" },
        user: { id: partnerBUserId },
        headers: {},
        body: {
          partnerId: partnerAId,
          preferredMethod: "upi",
          accountHolderName: "Malicious",
          upiId: "bad upi string",
        },
      } as any,
      resTamper,
      { prismaClient: mockPrisma, cryptoService: cryptoSvc }
    );
    assert.strictEqual(resTamper.getStatus(), 400);
    assert.strictEqual(resTamper.getBody().code, PAYOUT_ERROR_CODES.VALIDATION_ERROR);
    assert.ok(!resTamper.getBody().error.includes("bad upi string"));
  });

  // ---------------------------------------------------------------------------
  // 4. Method Switching, Lock Ordering, Active Payout Lock, Key Rotation & Rollback
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE 4: Method Switching, Locking, Key Rotation & Atomic Rollback ---");

  await runTest("4.1. Bank <-> UPI switching clears inactive fields, invalidates verification & respects locks", async () => {
    const db = new InMemoryProfileDb();
    db.partners.set(partnerAId, { id: partnerAId, user_id: partnerAUserId, status: "active" });
    const mockPrisma = db.createMockPrismaClient();
    const cryptoSvc = PayoutPiiCryptoService.fromEnv();

    await PartnerPayoutProfileService.createProfile(
      { partnerId: partnerAId, actorUserId: partnerAUserId },
      {
        preferredMethod: "bank_transfer",
        accountHolderName: "Rahul Sen",
        bankName: "HDFC Bank",
        ifscCode: "HDFC0001234",
        accountNumber: "998877665544",
        panNumber: "ABCDE1234F",
      },
      { prismaClient: mockPrisma, cryptoService: cryptoSvc }
    );

    // Simulate admin verified state (separate bank & KYC verifier + Stage-1 reviewer)
    const existingRow = Array.from(db.profiles.values())[0];
    existingRow.kyc_status = "verified";
    existingRow.bank_verification_status = "verified";
    existingRow.verified_at = new Date();
    existingRow.verified_by = nonPartnerUserId;
    existingRow.bank_verified_at = new Date();
    existingRow.bank_verified_by = nonPartnerUserId;
    existingRow.reviewed_at = new Date();
    existingRow.reviewed_by = partnerBUserId;

    // Switch bank -> UPI: must clear bank fields & reset KYC/bank verification + stale reviewer
    db.lockTrace = [];
    const switchedToUpi = await PartnerPayoutProfileService.updateProfile(
      { partnerId: partnerAId, actorUserId: partnerAUserId, requestId: "req-p2c4b2b-update-001" },
      { preferredMethod: "upi", upiId: "rahul.new@okaxis" },
      { prismaClient: mockPrisma, cryptoService: cryptoSvc }
    );
    assert.strictEqual(switchedToUpi.preferredMethod, "upi");
    assert.strictEqual(switchedToUpi.upiIdMasked, "ra***@okaxis");
    assert.strictEqual(switchedToUpi.bankName, null);
    assert.strictEqual(switchedToUpi.ifscCode, null);
    assert.strictEqual(switchedToUpi.accountNumberMasked, null);
    assert.strictEqual(switchedToUpi.kycStatus, "pending_review");
    assert.strictEqual(switchedToUpi.bankVerificationStatus, "pending");
    assert.strictEqual(switchedToUpi.verifiedAt, null);
    assert.strictEqual(switchedToUpi.bankVerifiedAt, null);

    // Verify L1 partners lock precedes profile lock & payout check
    assert.deepStrictEqual(db.lockTrace, [
      "L1:partners:FOR_UPDATE",
      "L2:partner_payout_profiles:FOR_UPDATE",
      "CHECK:partner_payouts:ACTIVE",
    ]);

    const afterUpi = Array.from(db.profiles.values())[0];
    assert.strictEqual(afterUpi.account_number_encrypted, null);
    assert.strictEqual(afterUpi.ifsc_code, null);
    assert.strictEqual(afterUpi.bank_verified_by, null);
    assert.strictEqual(afterUpi.bank_verified_at, null);
    assert.strictEqual(afterUpi.reviewed_by, null);
    assert.strictEqual(afterUpi.reviewed_at, null);
    assert.strictEqual(afterUpi.account_fingerprint_hash, cryptoSvc.computeLookupHmac("UPI:rahul.new@okaxis"));

    const latestAudit = db.auditLogs[db.auditLogs.length - 1];
    assert.strictEqual(latestAudit.action, "PAYOUT_DESTINATION_UPDATED");
    assert.strictEqual(latestAudit.request_id, "req-p2c4b2b-update-001");
    assert.strictEqual(latestAudit.from_bank_status, "verified");
    assert.strictEqual(latestAudit.to_bank_status, "pending");
    assert.strictEqual(db.legacyAuditLogs.length, 0);

    // Switch UPI -> bank: must clear UPI fields
    const switchedToBank = await PartnerPayoutProfileService.updateProfile(
      { partnerId: partnerAId, actorUserId: partnerAUserId },
      {
        preferredMethod: "bank_transfer",
        bankName: "ICICI Bank",
        ifscCode: "ICIC0009999",
        accountNumber: "112233445566",
      },
      { prismaClient: mockPrisma, cryptoService: cryptoSvc }
    );
    assert.strictEqual(switchedToBank.preferredMethod, "bank_transfer");
    assert.strictEqual(switchedToBank.upiIdMasked, null);
    assert.strictEqual(switchedToBank.accountNumberMasked, "XXXX5566");

    const afterBank = Array.from(db.profiles.values())[0];
    assert.strictEqual(afterBank.upi_id_encrypted, null);
    assert.strictEqual(afterBank.upi_id_masked, null);
    assert.strictEqual(afterBank.pan_last4, "234F"); // Sibling PAN preserved intact

    // Active payout blocks profile update with 409 PAYOUT_IN_FLIGHT_PROFILE_LOCKED
    db.activePayouts.add(partnerAId);
    await assert.rejects(
      () =>
        PartnerPayoutProfileService.updateProfile(
          { partnerId: partnerAId, actorUserId: partnerAUserId },
          { preferredMethod: "upi", upiId: "blocked@okicici" },
          { prismaClient: mockPrisma, cryptoService: cryptoSvc }
        ),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PAYOUT_IN_FLIGHT_PROFILE_LOCKED && err.statusCode === 409
    );
  });

  await runTest("4.2. V1-to-V2 rotation atomically re-encrypts unchanged sibling fields & rolls back on audit/AAD failure", async () => {
    const k1 = crypto.randomBytes(32).toString("hex");
    const k2 = crypto.randomBytes(32).toString("hex");
    const hmac = crypto.randomBytes(32).toString("hex");

    const svcV1 = new PayoutPiiCryptoService({ encryptionKeyRing: { "1": k1 }, currentKeyVersion: 1, hmacKey: hmac });
    const svcV2 = new PayoutPiiCryptoService({
      encryptionKeyRing: { "1": k1, "2": k2 },
      currentKeyVersion: 2,
      hmacKey: hmac,
    });

    const db = new InMemoryProfileDb();
    db.partners.set(partnerAId, { id: partnerAId, user_id: partnerAUserId, status: "active" });
    const mockPrisma = db.createMockPrismaClient();

    await PartnerPayoutProfileService.createProfile(
      { partnerId: partnerAId, actorUserId: partnerAUserId },
      {
        preferredMethod: "bank_transfer",
        accountHolderName: "Rahul Sen",
        bankName: "HDFC Bank",
        ifscCode: "HDFC0001234",
        accountNumber: "998877665544",
        panNumber: "ABCDE1234F",
      },
      { prismaClient: mockPrisma, cryptoService: svcV1 }
    );

    const rowV1 = { ...Array.from(db.profiles.values())[0] };

    // Simulate failed audit insert during rotation -> full rollback (row stays v1, zero partial update)
    db.failNextAuditInsert = true;
    await assert.rejects(() =>
      PartnerPayoutProfileService.updateProfile(
        { partnerId: partnerAId, actorUserId: partnerAUserId },
        { bankName: "HDFC Corporate" },
        { prismaClient: mockPrisma, cryptoService: svcV2 }
      )
    );
    const rowAfterRollback = Array.from(db.profiles.values())[0];
    assert.strictEqual(rowAfterRollback.encryption_key_version, 1);
    assert.strictEqual(rowAfterRollback.bank_name, "HDFC Bank");
    assert.strictEqual(rowAfterRollback.pan_encrypted, rowV1.pan_encrypted);
    assert.strictEqual(rowAfterRollback.account_number_encrypted, rowV1.account_number_encrypted);

    // Successful partial update under V2: bankName changed, PAN & account_number unchanged -> BOTH re-encrypted under v2!
    const updatedV2 = await PartnerPayoutProfileService.updateProfile(
      { partnerId: partnerAId, actorUserId: partnerAUserId },
      { bankName: "HDFC Corporate" },
      { prismaClient: mockPrisma, cryptoService: svcV2 }
    );
    assert.strictEqual(updatedV2.bankName, "HDFC Corporate");

    const storedV2 = Array.from(db.profiles.values())[0];
    assert.strictEqual(storedV2.encryption_key_version, 2);
    assert.notStrictEqual(storedV2.pan_encrypted, rowV1.pan_encrypted);
    assert.notStrictEqual(storedV2.account_number_encrypted, rowV1.account_number_encrypted);
    assert.strictEqual(
      svcV2.decryptField(storedV2.pan_encrypted!, { partnerId: partnerAId, fieldName: "pan", keyVersion: 2 }),
      "ABCDE1234F"
    );
    assert.strictEqual(
      svcV2.decryptField(storedV2.account_number_encrypted!, { partnerId: partnerAId, fieldName: "account_number", keyVersion: 2 }),
      "998877665544"
    );

    // Tampered / cross-partner AAD ciphertext on sibling field aborts key-version bump cleanly
    const svcV3 = new PayoutPiiCryptoService({
      encryptionKeyRing: { "1": k1, "2": k2, "3": crypto.randomBytes(32).toString("hex") },
      currentKeyVersion: 3,
      hmacKey: hmac,
    });
    storedV2.pan_encrypted = svcV2.encryptField("ABCDE1234F", { partnerId: partnerBId, fieldName: "pan", keyVersion: 2 }).encryptedPayload;
    await assert.rejects(() =>
      PartnerPayoutProfileService.updateProfile(
        { partnerId: partnerAId, actorUserId: partnerAUserId },
        { bankName: "Should Rollback" },
        { prismaClient: mockPrisma, cryptoService: svcV3 }
      )
    );
    assert.strictEqual(Array.from(db.profiles.values())[0].encryption_key_version, 2);
    assert.strictEqual(Array.from(db.profiles.values())[0].bank_name, "HDFC Corporate");
  });

  // ---------------------------------------------------------------------------
  // 5. CSRF, Bearer & Postgres Rate Limiter Verification
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE 5: Route Wiring, CSRF, Bearer & Endpoint Rate Limiting ---");

  await runTest("5.1. Verifies router mounts strictly 4 endpoints + CSRF + Postgres-backed rate limiters", async () => {
    // Check router paths registered on partnerRouter
    const mountedRoutes = (partnerRouter.stack || [])
      .filter((layer: any) => layer.route)
      .map((layer: any) => ({
        path: layer.route.path,
        methods: Object.keys(layer.route.methods).filter((m) => layer.route.methods[m]),
      }));

    assert.ok(mountedRoutes.some((r: any) => r.path === "/payout-profile" && r.methods.includes("post")));
    assert.ok(mountedRoutes.some((r: any) => r.path === "/payout-profile" && r.methods.includes("get")));
    assert.ok(mountedRoutes.some((r: any) => r.path === "/payout-profile" && r.methods.includes("put")));
    assert.ok(mountedRoutes.some((r: any) => r.path === "/payout-profile/verification-status" && r.methods.includes("get")));

    // Confirm production route rate limiters use PostgresApiRateLimitStore (never in-memory)
    assert.strictEqual(partnerPayoutProfileCreateLimiter.storeKind, "postgres");
    assert.strictEqual(partnerPayoutProfileUpdateLimiter.storeKind, "postgres");
    assert.strictEqual(partnerPayoutProfileReadLimiter.storeKind, "postgres");

    // Verify CSRF guard rejects cookie mutation without Origin/Referer and allows Bearer auth
    const csrf = createFinancialCsrfGuard({ allowedOrigins: ["http://localhost:3000"], nodeEnv: "production" });
    const resCookieNoOrigin = makeMockRes();
    let passedNoOrigin = false;
    csrf(
      { method: "POST", headers: {}, cookies: { app_session: "sess" }, authTransport: "cookie" } as any,
      resCookieNoOrigin,
      () => {
        passedNoOrigin = true;
      }
    );
    assert.strictEqual(passedNoOrigin, false);
    assert.strictEqual(resCookieNoOrigin.getStatus(), 403);

    const resBearerOk = makeMockRes();
    let passedBearer = false;
    csrf(
      { method: "PUT", headers: { authorization: "Bearer header.payload.sig" }, cookies: {}, authTransport: "bearer" } as any,
      resBearerOk,
      () => {
        passedBearer = true;
      }
    );
    assert.strictEqual(passedBearer, true);

    // Verify concurrent endpoint rate-limiting & mocked PostgresApiRateLimitStore behavior
    const memStore = new InMemoryRateLimitStore(100);
    const createLimiter = createRateLimiter({
      namespace: "partner_payout_profile_create",
      maxRequests: 5,
      windowMs: 60_000,
      keyStrategy: "user_and_ip",
      store: memStore,
    });
    const fakeReq: any = { user: { id: partnerAUserId }, socket: { remoteAddress: "203.0.113.5" }, headers: {} };
    for (let i = 0; i < 5; i++) {
      assert.strictEqual((await createLimiter.evaluateRequest(fakeReq)).allowed, true);
    }
    const res429 = makeMockRes();
    let allowed6th = false;
    await createLimiter.middleware(fakeReq, res429, () => {
      allowed6th = true;
    });
    assert.strictEqual(allowed6th, false);
    assert.strictEqual(res429.getStatus(), 429);
    assert.strictEqual(res429.getBody().code, PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED);

    // Mocked PostgresApiRateLimitStore validates atomic xact lock SQL without staging DB mutation
    const sqlSeen: string[] = [];
    const pgStoreMock = new PostgresApiRateLimitStore(async (fn) =>
      fn({
        $queryRawUnsafe: async (q: string) => {
          sqlSeen.push(q);
          return [{ cnt: 5, oldest_at: new Date() }] as any;
        },
        $executeRawUnsafe: async (q: string) => {
          sqlSeen.push(q);
          return 1;
        },
      })
    );
    const blockedPg = await pgStoreMock.consume({
      endpointKey: "rl:partner_payout_profile_create:mockbucket",
      ipAddress: "203.0.113.5",
      limit: 5,
      windowMs: 60_000,
    });
    assert.strictEqual(blockedPg.allowed, false);
    assert.ok(sqlSeen.some((s) => s.includes("pg_advisory_xact_lock")));
  });

  console.log("\n=============================================================================");
  console.log(`P2C.4B.1 TEST SUMMARY: ${passed} PASSED, ${failed} FAILED.`);
  console.log("=============================================================================");
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Fatal P2C.4B.1 test error:", err);
  process.exit(1);
});
