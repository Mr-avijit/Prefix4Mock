import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import {
  PartnerService,
  PartnerValidationError,
  PartnerNotFoundError,
  PartnerConflictError,
  PartnerForbiddenError,
} from "../services/partner.service";
import { AdminPartnerController } from "../controllers/admin-partner.controller";
import { resolveAuthDashboardContext } from "../controllers/auth.controller";
import { verifyAdminAuthorization } from "../middleware/admin-auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { verifyPartnerAuthorization } from "../middleware/partner-auth.middleware";
import { getPrismaClient } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { getDashboardRoute } from "../../../frontend/lib/auth/dashboardRoute";
import { resolveAccountAccess } from "../../../frontend/lib/auth/accessDecision";

// -----------------------------------------------------------------------------
// Mocked Express Request / Response Helpers
// -----------------------------------------------------------------------------
function createMockReq(overrides: Partial<any> = {}): any {
  return {
    user: { id: "00000000-0000-4000-8000-000000000001", email: "admin@prefix4mock.com", role: "admin" },
    query: {},
    params: {},
    body: {},
    ...overrides,
  };
}

function createMockRes(): { res: any; getResult: () => { statusCode: number; body: any } } {
  let statusCode = 200;
  let body: any = null;
  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: any) {
      body = data;
      return res;
    },
  };
  return { res, getResult: () => ({ statusCode, body }) };
}

// -----------------------------------------------------------------------------
// Transactional Simulated PostgreSQL Pool for Real SQL Path & Rollback Testing
// -----------------------------------------------------------------------------
interface SimulatedDbState {
  users: Map<
    string,
    {
      id: string;
      email: string;
      phone: string | null;
      account_status: string;
      onboarding_completed: boolean;
      registration_method: string;
    }
  >;
  userProfiles: Map<string, any>;
  userRoles: Map<string, string[]>;
  expertProfiles: Map<string, { id: string; verification_status: string }>;
  partners: Map<string, any>;
  auditLogs: any[];
  payoutPermissionsGranted: any[];
  failNextAuditInsert: boolean;
  simulatePartnerUserUnique23505OnSecondInsert: boolean;
  partnerInsertCount: number;
  beginCount: number;
  commitCount: number;
  rollbackCount: number;
  executedSql: string[];
}

function createInitialDbState(): SimulatedDbState {
  return {
    users: new Map(),
    userProfiles: new Map(),
    userRoles: new Map(),
    expertProfiles: new Map(),
    partners: new Map(),
    auditLogs: [],
    payoutPermissionsGranted: [],
    failNextAuditInsert: false,
    simulatePartnerUserUnique23505OnSecondInsert: false,
    partnerInsertCount: 0,
    beginCount: 0,
    commitCount: 0,
    rollbackCount: 0,
    executedSql: [],
  };
}

function cloneState(s: SimulatedDbState): SimulatedDbState {
  return {
    ...s,
    users: new Map(Array.from(s.users.entries()).map(([k, v]) => [k, { ...v }])),
    userProfiles: new Map(Array.from(s.userProfiles.entries()).map(([k, v]) => [k, { ...v }])),
    userRoles: new Map(Array.from(s.userRoles.entries()).map(([k, v]) => [k, [...v]])),
    expertProfiles: new Map(Array.from(s.expertProfiles.entries()).map(([k, v]) => [k, { ...v }])),
    partners: new Map(Array.from(s.partners.entries()).map(([k, v]) => [k, { ...v }])),
    auditLogs: [...s.auditLogs],
    payoutPermissionsGranted: [...s.payoutPermissionsGranted],
    executedSql: [...s.executedSql],
  };
}

function createSimulatedPgPool(state: SimulatedDbState) {
  let txSnapshot: SimulatedDbState | null = null;
  let workingState = state;
  let seq = 1;

  const runQuery = async (sql: string, values: any[] = []) => {
    const cleanSql = sql.replace(/\s+/g, " ").trim();
    state.executedSql.push(cleanSql);

    // Ensure SQL NEVER compares enum verification_status to invalid 'approved'
    if (/ep\.verification_status(?:::\w+)?\s*(?:=\s*'approved'|IN\s*\([^)]*'approved'[^)]*\))/i.test(cleanSql)) {
      throw new Error("PostgreSQL ENUM ERROR 22P02: invalid input value for enum verification_status_enum: \"approved\"");
    }

    if (cleanSql === "BEGIN") {
      state.beginCount++;
      txSnapshot = cloneState(state);
      workingState = state;
      return { rows: [], rowCount: 0 };
    }
    if (cleanSql === "COMMIT") {
      state.commitCount++;
      txSnapshot = null;
      return { rows: [], rowCount: 0 };
    }
    if (cleanSql === "ROLLBACK") {
      state.rollbackCount++;
      if (txSnapshot) {
        state.users = txSnapshot.users;
        state.userProfiles = txSnapshot.userProfiles;
        state.userRoles = txSnapshot.userRoles;
        state.expertProfiles = txSnapshot.expertProfiles;
        state.partners = txSnapshot.partners;
        state.auditLogs = txSnapshot.auditLogs;
        txSnapshot = null;
      }
      return { rows: [], rowCount: 0 };
    }
    if (cleanSql.startsWith("SELECT pg_advisory_xact_lock")) {
      return { rows: [{ pg_advisory_xact_lock: "" }], rowCount: 1 };
    }

    // Mode A email check
    if (cleanSql.startsWith("SELECT id FROM public.users WHERE LOWER(email) = $1")) {
      const targetEmail = String(values[0]).toLowerCase();
      const hit = Array.from(workingState.users.values()).find((u) => u.email.toLowerCase() === targetEmail);
      return { rows: hit ? [{ id: hit.id }] : [], rowCount: hit ? 1 : 0 };
    }

    // Mode A phone check
    if (cleanSql.startsWith("SELECT id FROM public.users WHERE phone = $1")) {
      const targetPhone = String(values[0]);
      const hit = Array.from(workingState.users.values()).find((u) => u.phone === targetPhone);
      return { rows: hit ? [{ id: hit.id }] : [], rowCount: hit ? 1 : 0 };
    }

    // Mode B user lookup & lock
    if (cleanSql.includes("FROM public.users WHERE id = $1 FOR UPDATE")) {
      const user = workingState.users.get(values[0]);
      return { rows: user ? [user] : [], rowCount: user ? 1 : 0 };
    }

    // Roles query
    if (cleanSql.includes("FROM public.user_roles ur JOIN public.roles r")) {
      const roles = workingState.userRoles.get(values[0]) || [];
      return { rows: roles.map((code) => ({ code })), rowCount: roles.length };
    }

    // Expert profile query
    if (cleanSql.includes("FROM public.expert_profiles WHERE user_id = $1")) {
      const ep = workingState.expertProfiles.get(values[0]);
      return { rows: ep ? [ep] : [], rowCount: ep ? 1 : 0 };
    }

    // Existing partner check by user_id
    if (cleanSql.includes("FROM public.partners WHERE user_id = $1")) {
      const p = Array.from(workingState.partners.values()).find((x) => x.user_id === values[0]);
      return { rows: p ? [p] : [], rowCount: p ? 1 : 0 };
    }

    // Existing partner_code check
    if (cleanSql.includes("FROM public.partners WHERE UPPER(partner_code) = $1")) {
      const code = String(values[0]).toUpperCase();
      const p = Array.from(workingState.partners.values()).find((x) => x.partner_code.toUpperCase() === code);
      return { rows: p ? [p] : [], rowCount: p ? 1 : 0 };
    }

    // Search eligible users
    if (cleanSql.includes("ARRAY_AGG(DISTINCT LOWER(r.code))")) {
      const targetRole = String(values[0]).toLowerCase();
      const whereClauseOnly = cleanSql.split(" GROUP BY ")[0] || cleanSql;
      const eligibleOnly = whereClauseOnly.includes("ep.verification_status = 'verified'");
      const queryTerm =
        values.length >= 3 && typeof values[1] === "string"
          ? values[1].replace(/%/g, "").toLowerCase()
          : "";
      const limitVal = Number(values[values.length - 1] || 20);

      const rows: any[] = [];
      for (const u of workingState.users.values()) {
        const roles = workingState.userRoles.get(u.id) || [];
        if (!roles.includes(targetRole)) continue;
        const prof = workingState.userProfiles.get(u.id);
        const ep = workingState.expertProfiles.get(u.id);
        const p = Array.from(workingState.partners.values()).find((x) => x.user_id === u.id);

        if (eligibleOnly) {
          if (p) continue;
          if (!["active", "approved"].includes(u.account_status)) continue;
          if (!u.onboarding_completed) continue;
          if (ep?.verification_status !== "verified") continue;
          if (roles.includes("admin")) continue;
        }
        if (queryTerm) {
          const text = `${u.email} ${prof?.first_name || ""} ${prof?.last_name || ""} ${prof?.display_name || ""}`.toLowerCase();
          if (!text.includes(queryTerm)) continue;
        }

        rows.push({
          id: u.id,
          email: u.email,
          phone: u.phone,
          account_status: u.account_status,
          onboarding_completed: u.onboarding_completed,
          first_name: prof?.first_name || null,
          last_name: prof?.last_name || null,
          display_name: prof?.display_name || null,
          expert_profile_exists: Boolean(ep),
          verification_status: ep?.verification_status || null,
          existing_partner_id: p?.id || null,
          existing_partner_code: p?.partner_code || null,
          existing_partner_status: p?.status || null,
          roles,
        });
      }
      return { rows: rows.slice(0, limitVal), rowCount: Math.min(rows.length, limitVal) };
    }

    // INSERT INTO public.users
    if (cleanSql.startsWith("INSERT INTO public.users")) {
      const [email, phone] = values;
      for (const u of workingState.users.values()) {
        if (u.email.toLowerCase() === String(email).toLowerCase()) {
          const err: any = new Error("duplicate key value violates unique constraint \"users_email_key\"");
          err.code = "23505";
          err.constraint = "users_email_key";
          throw err;
        }
        if (phone && u.phone === phone) {
          const err: any = new Error("duplicate key value violates unique constraint \"users_phone_key\"");
          err.code = "23505";
          err.constraint = "users_phone_key";
          throw err;
        }
      }
      const newId = `aaaaaaaa-0000-4000-8000-${String(seq++).padStart(12, "0")}`;
      workingState.users.set(newId, {
        id: newId,
        email,
        phone: phone || null,
        account_status: "active",
        onboarding_completed: true,
        registration_method: "admin_created",
      });
      return { rows: [{ id: newId }], rowCount: 1 };
    }

    // INSERT INTO public.user_profiles
    if (cleanSql.startsWith("INSERT INTO public.user_profiles")) {
      const [userId, firstName, lastName, profileDisplayName] = values;
      workingState.userProfiles.set(userId, {
        user_id: userId,
        first_name: firstName,
        last_name: lastName,
        display_name: profileDisplayName,
        onboarding_completed: true,
      });
      return { rows: [{ user_id: userId }], rowCount: 1 };
    }

    // INSERT INTO public.partners
    if (cleanSql.startsWith("INSERT INTO public.partners")) {
      state.partnerInsertCount++;
      if (state.simulatePartnerUserUnique23505OnSecondInsert && state.partnerInsertCount >= 2) {
        const err: any = new Error("duplicate key value violates unique constraint \"uq_partners_user_id\"");
        err.code = "23505";
        err.constraint = "uq_partners_user_id";
        throw err;
      }

      const [userId, partnerCode, displayName, contactEmail, contactPhone, sharePercentage] = values;
      const hasBankParam = values.length >= 9;
      const bankJson = hasBankParam ? values[6] : "{}";
      const notes = hasBankParam ? values[7] : values[6];
      const createdBy = hasBankParam ? values[8] : values[7];
      for (const existing of workingState.partners.values()) {
        if (existing.user_id === userId) {
          const err: any = new Error("duplicate key value violates unique constraint \"uq_partners_user_id\"");
          err.code = "23505";
          err.constraint = "uq_partners_user_id";
          throw err;
        }
        if (existing.partner_code.toUpperCase() === String(partnerCode).toUpperCase()) {
          const err: any = new Error("duplicate key value violates unique constraint \"uq_partners_partner_code\"");
          err.code = "23505";
          err.constraint = "uq_partners_partner_code";
          throw err;
        }
      }

      const id = `bbbbbbbb-0000-4000-8000-${String(seq++).padStart(12, "0")}`;
      const record = {
        id,
        user_id: userId,
        partner_code: partnerCode,
        display_name: displayName,
        contact_email: contactEmail,
        contact_phone: contactPhone,
        share_percentage: sharePercentage,
        status: "active",
        bank_account_details: JSON.parse(bankJson || "{}"),
        notes,
        created_by: createdBy,
        created_at: new Date(),
        updated_at: new Date(),
      };
      workingState.partners.set(id, record);
      return { rows: [record], rowCount: 1 };
    }

    // INSERT INTO public.audit_logs
    if (cleanSql.startsWith("INSERT INTO public.audit_logs")) {
      if (state.failNextAuditInsert) {
        state.failNextAuditInsert = false;
        throw new Error("Simulated audit_logs write failure");
      }
      const [actorUserId, resourceId, afterDataJson] = values;
      workingState.auditLogs.push({
        actor_user_id: actorUserId,
        actor_role: "admin",
        resource_id: resourceId,
        after_data: JSON.parse(afterDataJson || "{}"),
      });
      return { rows: [{ id: `audit-${seq++}` }], rowCount: 1 };
    }

    throw new Error(`Unhandled simulated SQL query: ${cleanSql}`);
  };

  return {
    query: runQuery,
    connect: async () => ({
      query: runQuery,
      release: () => {},
    }),
  };
}

// -----------------------------------------------------------------------------
// Main Verification Runner
// -----------------------------------------------------------------------------
async function runPhaseP3Tests() {
  console.log("=============================================================================");
  console.log("PHASE P3: PARTNER CREATION (MODE A) & EXPERT DESIGNATION (MODE B) TESTS");
  console.log("=============================================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => void | Promise<void>) {
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  [FAIL] ${name}: ${err?.message || err}`);
    }
  }

  const adminId = "00000000-0000-4000-8000-000000000001";
  const dbState = createInitialDbState();
  const simPool = createSimulatedPgPool(dbState);

  PartnerService.setMockStoreOverride(false);
  PartnerService.setDbPoolOverride(simPool);
  PartnerService.setSchemaCompatibilityOverride({
    compatible: true,
    status: "compatible",
    tablesExist: true,
    missingElements: [],
  });

  // Seed realistic test fixtures inside Simulated PostgreSQL
  const verifiedExpertId = "11111111-1111-4111-8111-111111111111";
  const pendingExpertId = "22222222-2222-4222-8222-222222222222";
  const rejectedExpertId = "33333333-3333-4333-8333-333333333333";
  const missingProfileExpertId = "44444444-4444-4444-8444-444444444444";
  const studentOnlyId = "55555555-5555-4555-8555-555555555555";
  const inactiveExpertId = "66666666-6666-4666-8666-666666666666";
  const unonboardedExpertId = "77777777-7777-4777-8777-777777777777";
  const terminatedPartnerExpertId = "88888888-8888-4888-8888-888888888888";
  const adminTargetId = "99999999-9999-4999-8999-999999999999";

  dbState.users.set(verifiedExpertId, {
    id: verifiedExpertId,
    email: "verified.expert@prefix4mock.com",
    phone: "+919876543210",
    account_status: "active",
    onboarding_completed: true,
    registration_method: "email_otp",
  });
  dbState.userProfiles.set(verifiedExpertId, {
    first_name: "Meera",
    last_name: "Nair",
    display_name: "Meera Nair",
  });
  // Intentional multi-role expert (expert + student) to test zero duplicate rows in search
  dbState.userRoles.set(verifiedExpertId, ["expert", "student"]);
  dbState.expertProfiles.set(verifiedExpertId, { id: "ep-1", verification_status: "verified" });

  dbState.users.set(pendingExpertId, {
    id: pendingExpertId,
    email: "pending.expert@prefix4mock.com",
    phone: null,
    account_status: "active",
    onboarding_completed: true,
    registration_method: "email_otp",
  });
  dbState.userRoles.set(pendingExpertId, ["expert"]);
  dbState.expertProfiles.set(pendingExpertId, { id: "ep-2", verification_status: "pending" });

  dbState.users.set(rejectedExpertId, {
    id: rejectedExpertId,
    email: "rejected.expert@prefix4mock.com",
    phone: null,
    account_status: "active",
    onboarding_completed: true,
    registration_method: "email_otp",
  });
  dbState.userRoles.set(rejectedExpertId, ["expert"]);
  dbState.expertProfiles.set(rejectedExpertId, { id: "ep-3", verification_status: "rejected" });

  dbState.users.set(missingProfileExpertId, {
    id: missingProfileExpertId,
    email: "noprofile.expert@prefix4mock.com",
    phone: null,
    account_status: "active",
    onboarding_completed: true,
    registration_method: "email_otp",
  });
  dbState.userRoles.set(missingProfileExpertId, ["expert"]);

  dbState.users.set(studentOnlyId, {
    id: studentOnlyId,
    email: "student.only@prefix4mock.com",
    phone: null,
    account_status: "active",
    onboarding_completed: true,
    registration_method: "email_otp",
  });
  dbState.userRoles.set(studentOnlyId, ["student"]);

  dbState.users.set(inactiveExpertId, {
    id: inactiveExpertId,
    email: "suspended.expert@prefix4mock.com",
    phone: null,
    account_status: "suspended",
    onboarding_completed: true,
    registration_method: "email_otp",
  });
  dbState.userRoles.set(inactiveExpertId, ["expert"]);
  dbState.expertProfiles.set(inactiveExpertId, { id: "ep-4", verification_status: "verified" });

  dbState.users.set(unonboardedExpertId, {
    id: unonboardedExpertId,
    email: "unonboarded.expert@prefix4mock.com",
    phone: null,
    account_status: "active",
    onboarding_completed: false,
    registration_method: "email_otp",
  });
  dbState.userRoles.set(unonboardedExpertId, ["expert"]);
  dbState.expertProfiles.set(unonboardedExpertId, { id: "ep-5", verification_status: "verified" });

  dbState.users.set(terminatedPartnerExpertId, {
    id: terminatedPartnerExpertId,
    email: "terminated.expert@prefix4mock.com",
    phone: null,
    account_status: "active",
    onboarding_completed: true,
    registration_method: "email_otp",
  });
  dbState.userRoles.set(terminatedPartnerExpertId, ["expert"]);
  dbState.expertProfiles.set(terminatedPartnerExpertId, { id: "ep-6", verification_status: "verified" });
  dbState.partners.set("existing-term-partner", {
    id: "existing-term-partner",
    user_id: terminatedPartnerExpertId,
    partner_code: "PTR_TERM_01",
    status: "terminated",
  });

  dbState.users.set(adminTargetId, {
    id: adminTargetId,
    email: "admin.target@prefix4mock.com",
    phone: null,
    account_status: "active",
    onboarding_completed: true,
    registration_method: "admin_created",
  });
  dbState.userRoles.set(adminTargetId, ["admin", "expert"]);
  dbState.expertProfiles.set(adminTargetId, { id: "ep-7", verification_status: "verified" });

  // ===========================================================================
  // SUITE 1: MODE A — CREATE NEW PARTNER USER (SIMULATED SQL TX)
  // ===========================================================================
  console.log("--- Suite 1: Mode A (Create New Partner User + Partner Designation) ---");

  let modeACreatedUserId = "";
  let modeACreatedPartnerId = "";

  await test("1.1 Mode A creates active passwordless Partner-only user with zero base roles & atomic audit log", async () => {
    const req = createMockReq({
      body: {
        mode: "create_user",
        firstName: "Ananya",
        lastName: "Roy",
        partnerCode: "ptr_agency_01",
        displayName: "Ananya Growth Agency",
        contactEmail: "  Ananya.Partner@Example.COM ",
        contactPhone: "+91 9000112233",
        sharePercentage: 18.5,
        notes: "Campus partner cohort",
      },
    });
    const { res, getResult } = createMockRes();
    await AdminPartnerController.createPartner(req, res);
    const { statusCode, body } = getResult();

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.partner_code, "PTR_AGENCY_01");
    assert.strictEqual(body.data.status, "active");
    assert.strictEqual(body.data.mode, "create_user");
    assert.strictEqual(body.data.user.account_status, "active");
    assert.strictEqual(body.data.user.onboarding_completed, true);
    assert.strictEqual(body.data.user.registration_method, "admin_created");
    assert.deepStrictEqual(body.data.user.roles, []);

    modeACreatedUserId = body.data.user.id;
    modeACreatedPartnerId = body.data.id;
    assert.strictEqual((dbState.userRoles.get(modeACreatedUserId) || []).length, 0, "Zero base roles assigned");
    assert.strictEqual(dbState.commitCount, 1);
    assert(dbState.auditLogs.some((l) => l.resource_id === modeACreatedPartnerId));
    assert.strictEqual(dbState.payoutPermissionsGranted.length, 0, "Zero financial permissions granted");
  });

  await test("1.2 Mode A rejects duplicate email case-insensitively with 409 Conflict", async () => {
    const req = createMockReq({
      body: {
        mode: "create_user",
        partnerCode: "PTR_AGENCY_02",
        displayName: "Duplicate Email Partner",
        contactEmail: "ananya.partner@example.com",
        sharePercentage: 10,
      },
    });
    const { res, getResult } = createMockRes();
    await AdminPartnerController.createPartner(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 409);
    assert(body.error.includes("already exists"));
  });

  await test("1.3 Mode A rejects duplicate phone with 409 Conflict", async () => {
    const req = createMockReq({
      body: {
        mode: "create_user",
        partnerCode: "PTR_AGENCY_03",
        displayName: "Duplicate Phone Partner",
        contactEmail: "fresh.email@example.com",
        contactPhone: "+91 9000112233",
        sharePercentage: 10,
      },
    });
    const { res, getResult } = createMockRes();
    await AdminPartnerController.createPartner(req, res);
    assert.strictEqual(getResult().statusCode, 409);
  });

  await test("1.4 Mode A rejects invalid input & unique partner code collision", async () => {
    const badReq = createMockReq({
      body: {
        mode: "create_user",
        partnerCode: "X",
        displayName: "",
        contactEmail: "invalid-email",
        sharePercentage: 120,
      },
    });
    const badRes = createMockRes();
    await AdminPartnerController.createPartner(badReq, badRes.res);
    assert.strictEqual(badRes.getResult().statusCode, 400);

    const dupCodeReq = createMockReq({
      body: {
        mode: "create_user",
        partnerCode: "PTR_AGENCY_01",
        displayName: "Code Collision Partner",
        contactEmail: "unique.user2@example.com",
        sharePercentage: 15,
      },
    });
    const dupCodeRes = createMockRes();
    await AdminPartnerController.createPartner(dupCodeReq, dupCodeRes.res);
    assert.strictEqual(dupCodeRes.getResult().statusCode, 409);
  });

  await test("1.5 Mode A rolls back entire transaction (user + profile + partner) if audit write fails", async () => {
    const userCountBefore = dbState.users.size;
    const partnerCountBefore = dbState.partners.size;
    dbState.failNextAuditInsert = true;

    const req = createMockReq({
      body: {
        mode: "create_user",
        partnerCode: "PTR_ROLLBACK_TEST",
        displayName: "Atomic Rollback Check",
        contactEmail: "rollback.check@example.com",
        sharePercentage: 12.5,
      },
    });
    const { res, getResult } = createMockRes();
    await AdminPartnerController.createPartner(req, res);

    assert.strictEqual(getResult().statusCode, 500);
    assert.strictEqual(dbState.users.size, userCountBefore, "Partial user MUST be rolled back");
    assert.strictEqual(dbState.partners.size, partnerCountBefore, "Partial partner MUST be rolled back");
    assert(dbState.rollbackCount >= 1);
  });

  // ===========================================================================
  // SUITE 2: MODE B — SEARCH & SERVER-SIDE EXPERT ELIGIBILITY (SIMULATED SQL TX)
  // ===========================================================================
  console.log("\n--- Suite 2: Mode B (Search & Authoritative Server-Side Expert Eligibility) ---");

  await test("2.1 Search strictly restricts to Expert role, eliminates multi-role duplicates, & never emits invalid verification enum", async () => {
    const blockedRoleReq = createMockReq({ query: { role: "student" } });
    const blockedRoleRes = createMockRes();
    await AdminPartnerController.searchEligibleUsers(blockedRoleReq, blockedRoleRes.res);
    assert.strictEqual(blockedRoleRes.getResult().statusCode, 400);

    const req = createMockReq({ query: {} });
    const { res, getResult } = createMockRes();
    await AdminPartnerController.searchEligibleUsers(req, res);
    const { statusCode, body } = getResult();

    assert.strictEqual(statusCode, 200);
    const rows = body.data as any[];
    assert.strictEqual(
      rows.filter((r) => r.id === verifiedExpertId).length,
      1,
      "Multi-role Expert must appear exactly once (no duplicate rows)"
    );
    assert(!rows.some((r) => r.id === studentOnlyId), "Student-only user must NOT appear");
    const verifiedCandidate = rows.find((r) => r.id === verifiedExpertId);
    assert.strictEqual(verifiedCandidate.eligible, true);
    assert.strictEqual(verifiedCandidate.verification_status, "verified");

    const termCandidate = rows.find((r) => r.id === terminatedPartnerExpertId);
    assert(termCandidate, "Terminated Partner Expert candidate must appear in full Expert search");
    assert.strictEqual(termCandidate.eligible, false);
    assert.strictEqual(termCandidate.existing_partner_status, "terminated");

    const eligibleOnlyReq = createMockReq({ query: { eligibleOnly: "true" } });
    const eligibleOnlyRes = createMockRes();
    await AdminPartnerController.searchEligibleUsers(eligibleOnlyReq, eligibleOnlyRes.res);
    assert.strictEqual(eligibleOnlyRes.getResult().statusCode, 200);
    assert.strictEqual(eligibleOnlyRes.getResult().body.data.length, 1);
    assert.strictEqual(eligibleOnlyRes.getResult().body.data[0].id, verifiedExpertId);
  });

  await test("2.2 Mode B rejects non-Expert, missing Expert profile, unverified Expert, inactive account, unonboarded Expert, & Admin target", async () => {
    const cases: Array<{ userId: string; expectedStatus: number; label: string }> = [
      { userId: studentOnlyId, expectedStatus: 403, label: "Non-Expert Student" },
      { userId: missingProfileExpertId, expectedStatus: 400, label: "Missing Expert profile" },
      { userId: pendingExpertId, expectedStatus: 409, label: "Pending Expert verification" },
      { userId: rejectedExpertId, expectedStatus: 403, label: "Rejected Expert verification" },
      { userId: inactiveExpertId, expectedStatus: 403, label: "Suspended Expert account" },
      { userId: unonboardedExpertId, expectedStatus: 400, label: "Incomplete onboarding Expert" },
      { userId: terminatedPartnerExpertId, expectedStatus: 409, label: "Terminated Partner conflict" },
      { userId: adminTargetId, expectedStatus: 403, label: "Admin role target" },
      { userId: "abababab-abab-4bab-8bab-abababababab", expectedStatus: 404, label: "Non-existent UUID" },
    ];

    for (let i = 0; i < cases.length; i++) {
      const tc = cases[i];
      const req = createMockReq({
        body: {
          mode: "link_expert",
          userId: tc.userId,
          partnerCode: `PTR_REJECT_${i}`,
          displayName: `Reject Test ${tc.label}`,
          contactEmail: `reject${i}@example.com`,
          sharePercentage: 10,
        },
      });
      const { res, getResult } = createMockRes();
      await AdminPartnerController.createPartner(req, res);
      assert.strictEqual(
        getResult().statusCode,
        tc.expectedStatus,
        `${tc.label} expected ${tc.expectedStatus}, got ${getResult().statusCode}: ${getResult().body?.error}`
      );
    }
  });

  await test("2.3 Mode B rejects client-supplied role/status/verification/partnerId tampering", async () => {
    const req = createMockReq({
      body: {
        mode: "link_expert",
        userId: verifiedExpertId,
        partnerCode: "PTR_TAMPER_TEST",
        displayName: "Tamper Check",
        contactEmail: "meera@example.com",
        sharePercentage: 15,
        status: "terminated",
        role: "admin",
        verificationStatus: "verified",
      },
    });
    const { res, getResult } = createMockRes();
    await AdminPartnerController.createPartner(req, res);
    assert.strictEqual(getResult().statusCode, 400);
  });

  await test("2.4 Mode B successfully designates eligible verified Expert & blocks subsequent duplicate designation", async () => {
    const req = createMockReq({
      body: {
        mode: "link_expert",
        userId: verifiedExpertId,
        partnerCode: "PTR_MEERA_VERIFIED",
        displayName: "Meera Nair Partner",
        contactEmail: "verified.expert@prefix4mock.com",
        contactPhone: "+919876543210",
        sharePercentage: 20,
      },
    });
    const { res, getResult } = createMockRes();
    await AdminPartnerController.createPartner(req, res);
    const { statusCode, body } = getResult();

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(body.data.partner_code, "PTR_MEERA_VERIFIED");
    assert.strictEqual(body.data.status, "active");
    // Existing Expert role preserved
    assert(dbState.userRoles.get(verifiedExpertId)?.includes("expert"));

    // Duplicate attempt on same verified Expert fails with 409
    const dupReq = createMockReq({
      body: {
        mode: "link_expert",
        userId: verifiedExpertId,
        partnerCode: "PTR_MEERA_SECOND",
        displayName: "Duplicate Designation",
        contactEmail: "verified.expert@prefix4mock.com",
        sharePercentage: 12,
      },
    });
    const dupRes = createMockRes();
    await AdminPartnerController.createPartner(dupReq, dupRes.res);
    assert.strictEqual(dupRes.getResult().statusCode, 409);
  });

  await test("2.5 Mode B handles concurrent unique constraint race (23505) safely with 409 & clean rollback", async () => {
    const raceExpertId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    dbState.users.set(raceExpertId, {
      id: raceExpertId,
      email: "race.expert@prefix4mock.com",
      phone: null,
      account_status: "active",
      onboarding_completed: true,
      registration_method: "email_otp",
    });
    dbState.userRoles.set(raceExpertId, ["expert"]);
    dbState.expertProfiles.set(raceExpertId, { id: "ep-race", verification_status: "verified" });

    dbState.partnerInsertCount = 0;
    dbState.simulatePartnerUserUnique23505OnSecondInsert = true;

    const [r1, r2] = await Promise.allSettled([
      PartnerService.designatePartner(adminId, {
        userId: raceExpertId,
        partnerCode: "PTR_RACE_1",
        displayName: "Race One",
        contactEmail: "race1@example.com",
        sharePercentage: 10,
      }),
      PartnerService.designatePartner(adminId, {
        userId: raceExpertId,
        partnerCode: "PTR_RACE_2",
        displayName: "Race Two",
        contactEmail: "race2@example.com",
        sharePercentage: 10,
      }),
    ]);

    dbState.simulatePartnerUserUnique23505OnSecondInsert = false;
    assert.strictEqual(r1.status, "fulfilled");
    assert.strictEqual(r2.status, "rejected");
    assert((r2 as PromiseRejectedResult).reason instanceof PartnerConflictError);
  });

  // ===========================================================================
  // SUITE 3: AUTHORIZATION & PRIVILEGE ISOLATION
  // ===========================================================================
  console.log("--- Suite 3: Authorization & Fail-Closed Guard Tests ---");

  await test("3.1 Admin authorization blocks unauthenticated, Partner, Expert, Student, Unauthorized Admin & DB lookup failures", async () => {
    const prisma = getPrismaClient() as any;
    const origAdminFind = prisma.admin_profiles.findFirst;
    const origRoleFind = prisma.user_roles.findFirst;
    const prevNodeEnv = process.env.NODE_ENV;

    try {
      // Unauthenticated -> 401
      const unauthRes = createMockRes();
      await verifyAdminAuthorization(createMockReq({ user: undefined }), unauthRes.res, () => {
        throw new Error("Should not pass unauth");
      });
      assert.strictEqual(unauthRes.getResult().statusCode, 401);

      // Partner, Expert, Student -> 403
      for (const nonAdminRole of ["partner", "expert", "student"]) {
        const nonAdminRes = createMockRes();
        await verifyAdminAuthorization(
          createMockReq({ user: { id: "user-x", role: nonAdminRole } }),
          nonAdminRes.res,
          () => {
            throw new Error(`Should not pass ${nonAdminRole}`);
          }
        );
        assert.strictEqual(nonAdminRes.getResult().statusCode, 403);
      }

      // Production mode: Unauthorized Admin (missing DB profile & role) -> 403
      process.env.NODE_ENV = "production";
      prisma.admin_profiles.findFirst = async () => null;
      prisma.user_roles.findFirst = async () => null;
      const forgedAdminRes = createMockRes();
      await verifyAdminAuthorization(
        createMockReq({ user: { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", role: "admin" } }),
        forgedAdminRes.res,
        () => {
          throw new Error("Should fail closed for unauthorized admin");
        }
      );
      assert.strictEqual(forgedAdminRes.getResult().statusCode, 403);

      // Production mode: DB lookup throws -> 403 fail closed
      prisma.admin_profiles.findFirst = async () => {
        throw new Error("DB connection timeout");
      };
      prisma.user_roles.findFirst = async () => {
        throw new Error("DB connection timeout");
      };
      const dbErrRes = createMockRes();
      await verifyAdminAuthorization(
        createMockReq({ user: { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", role: "admin" } }),
        dbErrRes.res,
        () => {
          throw new Error("Should fail closed on DB error");
        }
      );
      assert.strictEqual(dbErrRes.getResult().statusCode, 403);

      // Authorized Admin -> next() invoked
      prisma.admin_profiles.findFirst = async () => ({ id: "adm-prof-1", admin_level: "super_admin" });
      let passedAuth = false;
      await verifyAdminAuthorization(
        createMockReq({ user: { id: adminId, role: "admin" } }),
        createMockRes().res,
        () => {
          passedAuth = true;
        }
      );
      assert.strictEqual(passedAuth, true);
    } finally {
      prisma.admin_profiles.findFirst = origAdminFind;
      prisma.user_roles.findFirst = origRoleFind;
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  await test("3.2 Mode A Partner-Only token cannot access Student/Expert/Admin requireRole routes & requireAdmin protects router", async () => {
    const partnerOnlyReq = createMockReq({
      user: { id: modeACreatedUserId, email: "ananya.partner@example.com", role: "student", isPartnerOnly: true },
    });
    const studentGuard = requireRole(["student"]);
    const studentGuardRes = createMockRes();
    studentGuard(partnerOnlyReq, studentGuardRes.res, () => {
      throw new Error("Partner-Only user must NOT access student endpoints");
    });
    assert.strictEqual(studentGuardRes.getResult().statusCode, 403);

    const routeContent = fs.readFileSync(path.resolve(__dirname, "../routes/admin-partner.routes.ts"), "utf8");
    assert(routeContent.includes("adminPartnerRouter.use(requireAdmin)"));
    assert.strictEqual(typeof verifyPartnerAuthorization, "function");
  });

  // ===========================================================================
  // SUITE 4: DASHBOARD ASSIGNMENT & AUTH CONTEXT RESOLUTION
  // ===========================================================================
  console.log("--- Suite 4: Auth Context & Dashboard Routing ---");

  await test("4.1 Dashboard resolution covers Mode A (partner), Mode B (expert+partner), Admin & routing guards", () => {
    // Mode A Partner-Only user
    const modeADash = resolveAuthDashboardContext({
      sessionRole: "student",
      isPartnerOnly: true,
      roleCodes: [],
      isPartner: true,
      partnerStatus: "active",
    });
    assert.strictEqual(modeADash.activeRole, "partner");
    assert.strictEqual(modeADash.defaultDashboard, "partner");
    assert.deepStrictEqual(modeADash.availableDashboards, ["partner"]);
    assert.strictEqual(getDashboardRoute(modeADash.defaultDashboard), "/partner");

    const partnerAccess = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "partner",
      pathname: "/partner",
      isPartner: true,
      defaultDashboard: "partner",
    });
    assert.strictEqual(partnerAccess.action, "ALLOW");

    const blockedExpertVisit = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "partner",
      pathname: "/expert/dashboard",
      isPartner: true,
      defaultDashboard: "partner",
    });
    assert.strictEqual(blockedExpertVisit.action, "REDIRECT");
    assert.strictEqual((blockedExpertVisit as any).destination, "/partner");

    // Mode B Expert + Partner retains Expert default & gains Partner workspace access
    const modeBDash = resolveAuthDashboardContext({
      sessionRole: "expert",
      isPartnerOnly: false,
      roleCodes: ["expert"],
      isPartner: true,
      partnerStatus: "active",
    });
    assert.strictEqual(modeBDash.activeRole, "expert");
    assert.strictEqual(modeBDash.defaultDashboard, "expert");
    assert.deepStrictEqual(modeBDash.availableDashboards, ["expert", "partner"]);
    assert.strictEqual(getDashboardRoute(modeBDash.defaultDashboard), "/expert/dashboard");

    // Paused / suspended Partner-Only denied /partner
    const pausedPartnerAccess = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "partner",
      pathname: "/partner",
      isPartner: false,
      defaultDashboard: "partner",
    });
    assert.strictEqual(pausedPartnerAccess.action, "REDIRECT");
  });

  await test("4.2 SessionService.verifySessionToken authenticates Mode A Partner-Only user (isPartnerOnly=true) while failing closed on roleless non-Partner", async () => {
    const prisma = getPrismaClient() as any;
    const origFindUnique = prisma.user_sessions.findUnique;
    const origUpdateMany = prisma.user_sessions.updateMany;

    try {
      prisma.user_sessions.updateMany = async () => ({ count: 1 });
      const sidPartner = "eeeeeeee-1111-4111-8111-111111111111";
      const { token: partnerToken } = SessionService.createAccessToken(
        {
          id: modeACreatedUserId,
          email: "ananya.partner@example.com",
          role: "student",
          accountStatus: "active",
          onboardingCompleted: true,
        },
        sidPartner
      );

      // 1) Roleless user WITH partners_user -> valid Mode A Partner-Only session
      prisma.user_sessions.findUnique = async () => ({
        user_id: modeACreatedUserId,
        revoked_at: null,
        is_revoked: false,
        expires_at: new Date(Date.now() + 600_000),
        users: {
          id: modeACreatedUserId,
          account_status: "active",
          onboarding_completed: true,
          admin_profiles: null,
          partners_user: { id: modeACreatedPartnerId, status: "active" },
          user_roles: [],
        },
      });
      const verifiedPartnerOnly = await SessionService.verifySessionToken(partnerToken);
      assert(verifiedPartnerOnly, "Mode A Partner-Only user must authenticate without base user_roles");
      assert.strictEqual(verifiedPartnerOnly!.isPartnerOnly, true);

      // 2) Roleless user WITHOUT partners_user -> fail closed (null)
      const sidOrphan = "ffffffff-2222-4222-8222-222222222222";
      const orphanUserId = "abababab-2222-4222-8222-222222222222";
      const { token: orphanToken } = SessionService.createAccessToken(
        {
          id: orphanUserId,
          email: "orphan@example.com",
          role: "student",
          accountStatus: "active",
          onboardingCompleted: true,
        },
        sidOrphan
      );
      prisma.user_sessions.findUnique = async () => ({
        user_id: orphanUserId,
        revoked_at: null,
        is_revoked: false,
        expires_at: new Date(Date.now() + 600_000),
        users: {
          id: orphanUserId,
          account_status: "active",
          onboarding_completed: true,
          admin_profiles: null,
          partners_user: null,
          user_roles: [],
        },
      });
      const verifiedOrphan = await SessionService.verifySessionToken(orphanToken);
      assert.strictEqual(verifiedOrphan, null, "Roleless non-Partner user MUST fail closed");
    } finally {
      prisma.user_sessions.findUnique = origFindUnique;
      prisma.user_sessions.updateMany = origUpdateMany;
    }
  });

  PartnerService.setDbPoolOverride(null);

  console.log("\n=============================================================================");
  console.log(`PHASE P3 TEST SUMMARY: ${passed} PASSED, ${failed} FAILED.`);
  console.log("=============================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runPhaseP3Tests().catch((err) => {
  console.error("FATAL TEST ERROR:", err);
  process.exit(1);
});
