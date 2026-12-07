import assert from "node:assert";
import { Readable } from "node:stream";
import jwt from "jsonwebtoken";
import { createApp } from "../app";
import { config } from "../config/env";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { WalletService, WalletAuthorizationError } from "../services/wallet.service";
import { AdminWalletController } from "../controllers/admin-wallet.controller";
import { AdminController } from "../controllers/admin.controller";
import { SchoolService } from "../services/school.service";
import { CouponService } from "../services/coupon.service";

async function invokeExpressApp(
  app: ReturnType<typeof createApp>,
  opts: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: string;
  }
): Promise<{ statusCode: number; headers: Record<string, string | string[]>; text: string; json: any }> {
  const rawBuffer = opts.body ? Buffer.from(opts.body, "utf8") : Buffer.alloc(0);
  const req: any = Readable.from(rawBuffer.length > 0 ? [rawBuffer] : []);
  req.method = opts.method.toUpperCase();
  req.url = opts.url;
  req.originalUrl = opts.url;
  req.headers = {
    host: "localhost:4000",
    ...(rawBuffer.length > 0 ? { "content-length": String(rawBuffer.length) } : {}),
    ...Object.fromEntries(
      Object.entries(opts.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
    ),
  };
  req.socket = { remoteAddress: "127.0.0.1", encrypted: false };
  req.connection = req.socket;
  req.httpVersion = "1.1";
  req.httpVersionMajor = 1;
  req.httpVersionMinor = 1;

  return new Promise((resolve, reject) => {
    const resHeaders: Record<string, string | string[]> = {};
    const chunks: Buffer[] = [];
    let statusCode = 200;
    let finished = false;

    const finalize = () => {
      if (finished) return;
      finished = true;
      const text = Buffer.concat(chunks).toString("utf8");
      let json: any = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      resolve({ statusCode, headers: resHeaders, text, json });
    };

    const res: any = {
      statusCode: 200,
      headersSent: false,
      locals: {},
      setHeader(name: string, value: string | string[]) {
        resHeaders[name.toLowerCase()] = value;
      },
      getHeader(name: string) {
        return resHeaders[name.toLowerCase()];
      },
      getHeaders() {
        return { ...resHeaders };
      },
      removeHeader(name: string) {
        delete resHeaders[name.toLowerCase()];
      },
      status(code: number) {
        statusCode = code;
        this.statusCode = code;
        return this;
      },
      writeHead(code: number, headers?: Record<string, any>) {
        statusCode = code;
        this.statusCode = code;
        if (headers) {
          for (const [k, v] of Object.entries(headers)) {
            resHeaders[k.toLowerCase()] = v;
          }
        }
        this.headersSent = true;
        return this;
      },
      write(chunk: any) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        return true;
      },
      end(chunk?: any) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        this.headersSent = true;
        finalize();
        return this;
      },
      json(obj: any) {
        resHeaders["content-type"] = resHeaders["content-type"] || "application/json";
        return this.end(JSON.stringify(obj));
      },
      send(body: any) {
        if (typeof body === "object" && body !== null && !Buffer.isBuffer(body)) {
          return this.json(body);
        }
        return this.end(body ?? "");
      },
      on() {
        return this;
      },
      once() {
        return this;
      },
      emit() {
        return false;
      },
      removeListener() {
        return this;
      },
    };

    (app as any).handle(req, res, (err: any) => {
      if (err) return reject(err);
      if (!finished) {
        statusCode = 404;
        finalize();
      }
    });
  });
}

function makeMockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, any>,
    body: null as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    setHeader(k: string, v: any) {
      this.headers[k.toLowerCase()] = v;
    },
    json(data: any) {
      this.body = data;
      return this;
    },
    send(data: any) {
      this.body = data;
      return this;
    },
  };
  return res;
}

async function runTests() {
  console.log("======================================================================");
  console.log("  DEEP INTERNAL INTEGRATION AUDIT & ROOT-CAUSE VERIFICATION SUITE");
  console.log("======================================================================");

  let passed = 0;
  let total = 0;

  async function test(name: string, fn: () => Promise<void>) {
    total++;
    try {
      await fn();
      console.log(`  ✓ [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ✗ [FAIL] ${name}: ${err?.message || err}`);
      throw err;
    }
  }

  const adminId = "f7167705-38e7-4c4e-ab0e-cba9441f55d6";
  const admin2Id = "1fa9b66b-ded2-4670-b510-f04c433984d3";
  const studentId = "96533657-fc5a-46e6-953c-769b9e91270e";
  const partnerId = "aaaaaaaa-1111-4111-8111-111111111111";

  // Snapshot originals to restore cleanly after every test
  const origVerifySessionToken = SessionService.verifySessionToken;
  const origAdminProfileFindFirst = (prisma as any).admin_profiles.findFirst;
  const origAdminProfileFindMany = (prisma as any).admin_profiles.findMany;
  const origUserRolesFindFirst = (prisma as any).user_roles.findFirst;
  const origUserRolesFindMany = (prisma as any).user_roles.findMany;
  const origUserWalletsFindUnique = (prisma as any).user_wallets.findUnique;
  const origUserWalletsFindMany = (prisma as any).user_wallets.findMany;
  const origUserWalletsCount = (prisma as any).user_wallets.count;
  const origUserWalletsCreate = (prisma as any).user_wallets.create;
  const origWalletTxFindUnique = (prisma as any).wallet_transactions.findUnique;
  const origPrismaTx = (prisma as any).$transaction;
  const origSysSettingsFindUnique = (prisma as any).system_settings.findUnique;
  const origSchoolsFindMany = (prisma as any).schools.findMany;
  const origSchoolsCount = (prisma as any).schools.count;
  const origCouponsFindMany = (prisma as any).coupons.findMany;
  const origCouponsCount = (prisma as any).coupons.count;

  const restoreAll = () => {
    SessionService.verifySessionToken = origVerifySessionToken;
    (prisma as any).admin_profiles.findFirst = origAdminProfileFindFirst;
    (prisma as any).admin_profiles.findMany = origAdminProfileFindMany;
    (prisma as any).user_roles.findFirst = origUserRolesFindFirst;
    (prisma as any).user_roles.findMany = origUserRolesFindMany;
    (prisma as any).user_wallets.findUnique = origUserWalletsFindUnique;
    (prisma as any).user_wallets.findMany = origUserWalletsFindMany;
    (prisma as any).user_wallets.count = origUserWalletsCount;
    (prisma as any).user_wallets.create = origUserWalletsCreate;
    (prisma as any).wallet_transactions.findUnique = origWalletTxFindUnique;
    (prisma as any).$transaction = origPrismaTx;
    (prisma as any).system_settings.findUnique = origSysSettingsFindUnique;
    (prisma as any).schools.findMany = origSchoolsFindMany;
    (prisma as any).schools.count = origSchoolsCount;
    (prisma as any).coupons.findMany = origCouponsFindMany;
    (prisma as any).coupons.count = origCouponsCount;
  };

  try {
    // -------------------------------------------------------------------------
    // WALLET SECURITY CRITERIA (1 - 10)
    // -------------------------------------------------------------------------

    await test("1. Admin self-credit blocked at both controller and WalletService (403 SELF_WALLET_ADJUSTMENT_FORBIDDEN)", async () => {
      const req: any = {
        user: { id: adminId, role: "admin" },
        headers: {},
        body: {
          targetUserId: adminId,
          amountInr: 100,
          direction: "credit",
          reason: "self test",
        },
      };
      const res = makeMockRes();
      await AdminWalletController.adjustWallet(req, res);
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, "SELF_WALLET_ADJUSTMENT_FORBIDDEN");

      await assert.rejects(
        () =>
          WalletService.adminAdjustWallet(adminId, adminId, {
            amountPaise: 10000n,
            direction: "credit",
            reason: "self direct service",
          }),
        (err: any) => err instanceof WalletAuthorizationError && err.code === "SELF_WALLET_ADJUSTMENT_FORBIDDEN"
      );
    });

    await test("2. Admin cannot credit/adjust another Admin or SuperAdmin (DB admin_profiles / user_roles check)", async () => {
      (prisma as any).admin_profiles.findFirst = async ({ where }: any) =>
        where?.user_id === admin2Id ? { id: "ap-2", admin_level: "super_admin" } : null;
      (prisma as any).user_roles.findMany = async () => [{ roles: { code: "admin" } }];
      (prisma as any).user_wallets.findUnique = async () => null;

      await assert.rejects(
        () =>
          WalletService.adminAdjustWallet(adminId, admin2Id, {
            amountPaise: 5000n,
            direction: "credit",
            reason: "credit another admin",
          }),
        (err: any) => err instanceof WalletAuthorizationError && err.code === "ADMIN_WALLET_TARGET_FORBIDDEN"
      );

      // Even if admin_profiles is null, user_roles containing super_admin or admin must reject
      (prisma as any).admin_profiles.findFirst = async () => null;
      (prisma as any).user_roles.findMany = async () => [{ roles: { code: "super_admin" } }];
      await assert.rejects(
        () =>
          WalletService.adminAdjustWallet(adminId, admin2Id, {
            amountPaise: 5000n,
            direction: "debit",
            reason: "debit super_admin via user_roles",
          }),
        (err: any) => err instanceof WalletAuthorizationError && err.code === "ADMIN_WALLET_TARGET_FORBIDDEN"
      );
      restoreAll();
    });

    await test("3. Admin hitting GET /api/wallet/my via Express app returns 403 and NEVER creates user_wallets row", async () => {
      let createCalled = false;
      (prisma as any).user_wallets.create = async () => {
        createCalled = true;
        throw new Error("MUST NOT CREATE WALLET FOR ADMIN");
      };
      (prisma as any).admin_profiles.findFirst = async () => ({ id: "ap-1", admin_level: "super_admin" });
      (prisma as any).user_roles.findFirst = async () => ({ id: "ur-1" });
      SessionService.verifySessionToken = async () => ({
        id: adminId,
        email: "admin@prefix4mock.test",
        role: "admin",
        roles: ["admin"],
        onboarding_completed: true,
        isAdminVerified: true,
      } as any);

      const token = jwt.sign({ sub: adminId, role: "admin" }, config.JWT_SECRET || "test-jwt-secret");
      const app = createApp();
      const resp = await invokeExpressApp(app, {
        method: "GET",
        url: "/api/wallet/my",
        headers: { authorization: `Bearer ${token}` },
      });

      assert.strictEqual(resp.statusCode, 403);
      assert.strictEqual(resp.json?.code, "ADMIN_WALLET_FORBIDDEN");
      assert.strictEqual(createCalled, false, "getOrCreateWallet must never be invoked for admin");

      await assert.rejects(
        () => WalletService.getOrCreateWallet(adminId, "admin"),
        (err: any) => err instanceof WalletAuthorizationError
      );
      restoreAll();
    });

    await test("4. adminListWallets strictly excludes Admin/SuperAdmin accounts & blocks ?role=admin", async () => {
      let capturedWhere: any = null;
      (prisma as any).admin_profiles.findMany = async () => [{ user_id: adminId }];
      (prisma as any).user_roles.findMany = async () => [{ user_id: admin2Id }];
      (prisma as any).user_wallets.count = async ({ where }: any) => {
        capturedWhere = where;
        return 1;
      };
      (prisma as any).user_wallets.findMany = async () => [
        {
          id: "w-student-1",
          user_id: studentId,
          role: "student",
          available_balance_paise: 15000n,
          pending_balance_paise: 0n,
          locked_balance_paise: 0n,
          is_frozen: false,
          users: { id: studentId, email: "student@example.com" },
        },
      ];

      const list = await WalletService.adminListWallets({ role: "all", page: 1, limit: 20 });
      assert.strictEqual(list.wallets.length, 1);
      assert.deepStrictEqual(capturedWhere.role, { in: ["student", "aspirant", "expert"] });
      assert(capturedWhere.user_id.notIn.includes(adminId));
      assert(capturedWhere.user_id.notIn.includes(admin2Id));

      const req: any = { user: { id: adminId, role: "admin" }, query: { role: "admin" } };
      const res = makeMockRes();
      await AdminWalletController.listWallets(req, res);
      assert.strictEqual(res.statusCode, 400);
      assert.strictEqual(res.body.code, "ADMIN_WALLET_ROLE_EXCLUDED");
      restoreAll();
    });

    await test("5. Partner-only accounts cannot hold user_wallets (POL-019/025 partner isolation preserved)", async () => {
      (prisma as any).admin_profiles.findFirst = async () => null;
      (prisma as any).user_roles.findMany = async () => [{ roles: { code: "partner" } }];
      (prisma as any).user_wallets.findUnique = async () => null;

      await assert.rejects(
        () => WalletService.getOrCreateWallet(partnerId, "partner"),
        (err: any) => err instanceof WalletAuthorizationError && err.code === "ROLE_NOT_WALLET_ELIGIBLE"
      );

      await assert.rejects(
        () =>
          WalletService.adminAdjustWallet(adminId, partnerId, {
            amountPaise: 5000n,
            direction: "credit",
            reason: "should not credit partner earnings into user_wallets",
          }),
        (err: any) => err instanceof WalletAuthorizationError && err.code === "ROLE_NOT_WALLET_ELIGIBLE"
      );
      restoreAll();
    });

    await test("6. Admin adjustment of eligible student enforces idempotencyKey and emits user-isolated realtime event", async () => {
      (prisma as any).admin_profiles.findFirst = async () => null;
      (prisma as any).user_roles.findMany = async () => [{ roles: { code: "student" } }];
      (prisma as any).system_settings.findUnique = async () => null;

      const ledgerByIdempotency = new Map<string, any>();
      let balancePaise = 10000n;
      let txCounter = 0;

      (prisma as any).user_wallets.findUnique = async () => ({
        id: "wal-student-1",
        user_id: studentId,
        role: "student",
        available_balance_paise: balancePaise,
        pending_balance_paise: 0n,
        locked_balance_paise: 0n,
        is_frozen: false,
      });
      (prisma as any).wallet_transactions.findUnique = async ({ where }: any) =>
        ledgerByIdempotency.get(where.idempotency_key) || null;
      (prisma as any).$transaction = async (cb: any) => {
        const txClient = {
          wallet_transactions: {
            findUnique: async ({ where }: any) => ledgerByIdempotency.get(where.idempotency_key) || null,
            create: async ({ data }: any) => {
              txCounter++;
              const rec = { id: `tx-${txCounter}`, ...data };
              ledgerByIdempotency.set(data.idempotency_key, rec);
              return rec;
            },
          },
          user_wallets: {
            findUnique: async () => ({
              id: "wal-student-1",
              user_id: studentId,
              role: "student",
              available_balance_paise: balancePaise,
              pending_balance_paise: 0n,
              locked_balance_paise: 0n,
              is_frozen: false,
            }),
            update: async ({ data }: any) => {
              balancePaise = data.available_balance_paise;
              return { id: "wal-student-1", available_balance_paise: balancePaise };
            },
          },
          wallet_audit_logs: {
            create: async () => ({ id: "audit-1" }),
          },
        };
        return cb(txClient);
      };

      const studentEvents: any[] = [];
      const otherUserEvents: any[] = [];
      const unsubStudent = WalletService.onWalletUpdated(studentId, (evt) => studentEvents.push(evt));
      const unsubOther = WalletService.onWalletUpdated(admin2Id, (evt) => otherUserEvents.push(evt));

      try {
        const first = await WalletService.adminAdjustWallet(adminId, studentId, {
          amountPaise: 5000n,
          direction: "credit",
          reason: "Refund credit",
          idempotencyKey: "req-idem-001",
        });
        const duplicate = await WalletService.adminAdjustWallet(adminId, studentId, {
          amountPaise: 5000n,
          direction: "credit",
          reason: "Refund credit retry",
          idempotencyKey: "req-idem-001",
        });

        assert.strictEqual(txCounter, 1, "Idempotent retry must execute single ledger credit");
        assert.strictEqual(balancePaise, 15000n);
        assert.strictEqual(first.id, duplicate.id);
        assert.strictEqual(studentEvents.length >= 1, true, "Beneficiary listener must receive realtime event");
        assert.strictEqual(otherUserEvents.length, 0, "Other user listeners must remain completely isolated");
      } finally {
        unsubStudent();
        unsubOther();
        restoreAll();
      }
    });

    // -------------------------------------------------------------------------
    // SCHOOL MANAGEMENT & COUPON FILTER BACKEND FIXES (7 - 10)
    // -------------------------------------------------------------------------

    await test("7. AdminController.getSchools forwards category, pin_code, sortBy, sortOrder and returns success:true payload", async () => {
      let receivedParams: any = null;
      const origGetList = SchoolService.getSchoolsList;
      SchoolService.getSchoolsList = async (p: any) => {
        receivedParams = p;
        return {
          list: [{ id: "sch-1", name: "Model School", pin_code: "700001", status: "active" }],
          totalRecords: 1,
          page: 1,
          limit: 10,
          totalPages: 1,
        } as any;
      };

      try {
        const req: any = {
          user: { id: adminId, role: "admin" },
          query: {
            search: "700001",
            district: "Kolkata",
            category: "Secondary",
            pin_code: "700001",
            sortBy: "pin_code",
            sortOrder: "DESC",
            page: "1",
            limit: "10",
          },
        };
        const res = makeMockRes();
        await AdminController.getSchools(req, res);

        assert.strictEqual(res.body.success, true);
        assert.strictEqual(res.body.data.totalRecords, 1);
        assert.strictEqual(receivedParams.category, "Secondary");
        assert.strictEqual(receivedParams.pin_code, "700001");
        assert.strictEqual(receivedParams.sortBy, "pin_code");
        assert.strictEqual(receivedParams.sortOrder, "DESC");
      } finally {
        SchoolService.getSchoolsList = origGetList;
      }
    });

    await test("8. SchoolService.getSchoolsList searches pin_code and getDistinctMetadata uses DISTINCT queries", async () => {
      let capturedFindManyArgs: any = null;
      const distinctCalls: any[] = [];
      (prisma as any).schools.findMany = async (args: any) => {
        if (args.distinct) {
          distinctCalls.push(args.distinct);
          if (args.distinct.includes("district")) return [{ district: "Pune" }];
          if (args.distinct.includes("category")) return [{ category: "Higher Secondary" }];
          if (args.distinct.includes("management")) return [{ management: "Government" }];
          return [{ block: "Haveli" }];
        }
        capturedFindManyArgs = args;
        return [{ id: "sch-1", name: "Govt School", pin_code: "411001" }];
      };
      (prisma as any).schools.count = async () => 1;

      const listRes = await SchoolService.getSchoolsList({
        search: "411001",
        pin_code: "411001",
        sortBy: "pin_code",
        sortOrder: "DESC",
      });
      assert.strictEqual(listRes.list.length, 1);
      assert(capturedFindManyArgs.where.OR.some((c: any) => "pin_code" in c));
      assert.deepStrictEqual(capturedFindManyArgs.orderBy, { pin_code: "desc" });

      const meta = await SchoolService.getDistinctMetadata();
      assert.deepStrictEqual(meta.districts, ["Pune"]);
      assert.deepStrictEqual(meta.categories, ["Higher Secondary"]);
      assert.deepStrictEqual(meta.managements, ["Government"]);
      assert.strictEqual(distinctCalls.length, 3, "Metadata must use 3 DISTINCT queries");

      const blocks = await SchoolService.getDistinctBlocks("Pune");
      assert.deepStrictEqual(blocks, ["Haveli"]);
      restoreAll();
    });

    await test("9. Admin routes accept both PUT and PATCH for /api/admin/content/schools/:id", async () => {
      const origUpdateSchool = SchoolService.updateSchool;
      SchoolService.updateSchool = async () => true as any;
      (prisma as any).admin_profiles.findFirst = async () => ({ id: "ap-1", admin_level: "admin" });
      SessionService.verifySessionToken = async () => ({
        id: adminId,
        email: "admin@prefix4mock.test",
        role: "admin",
        roles: ["admin"],
        onboarding_completed: true,
        isAdminVerified: true,
      } as any);

      try {
        const token = jwt.sign({ sub: adminId, role: "admin" }, config.JWT_SECRET || "test-jwt-secret");
        const app = createApp();
        for (const method of ["PUT", "PATCH"] as const) {
          const resp = await invokeExpressApp(app, {
            method,
            url: "/api/admin/content/schools/11111111-1111-4111-8111-111111111111",
            headers: {
              authorization: `Bearer ${token}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({ status: "inactive" }),
          });
          assert.strictEqual(resp.statusCode, 200, `${method} /api/admin/content/schools/:id should succeed`);
          assert.strictEqual(resp.json?.success, true);
        }
      } finally {
        SchoolService.updateSchool = origUpdateSchool;
        restoreAll();
      }
    });

    await test("10. CouponService.getCouponsList applies portal_role filter via AdminController.getCoupons", async () => {
      let capturedWhere: any = null;
      (prisma as any).coupons.findMany = async ({ where }: any) => {
        capturedWhere = where;
        return [];
      };
      (prisma as any).coupons.count = async () => 0;

      const req: any = {
        user: { id: adminId, role: "admin" },
        query: { portal_role: "STUDENT" },
      };
      const res = makeMockRes();
      await AdminController.getCoupons(req, res);

      assert.strictEqual(res.body.success, true);
      assert.deepStrictEqual(capturedWhere.coupon_portal_mapping, {
        some: { portal_role: { equals: "STUDENT", mode: "insensitive" } },
      });
      restoreAll();
    });

    await test("11. SSE /api/wallet/events enforces 403 for Admin (incl. /quota), delivers to 2 concurrent beneficiary streams, isolates other users, and cleans up on disconnect", async () => {
      const { EventEmitter } = await import("node:events");
      const { WalletController } = await import("../controllers/wallet.controller");

      const token = jwt.sign({ sub: adminId, role: "admin" }, config.JWT_SECRET || "test-jwt-secret");
      (prisma as any).admin_profiles.findFirst = async () => ({ id: "ap-1", admin_level: "super_admin" });
      SessionService.verifySessionToken = async () => ({
        id: adminId,
        email: "admin@prefix4mock.test",
        role: "admin",
        roles: ["admin"],
        onboarding_completed: true,
        isAdminVerified: true,
      } as any);

      const app = createApp();
      const quotaResp = await invokeExpressApp(app, {
        method: "GET",
        url: "/api/wallet/quota",
        headers: { authorization: `Bearer ${token}` },
      });
      assert.strictEqual(quotaResp.statusCode, 403);
      assert.strictEqual(quotaResp.json?.code, "ADMIN_WALLET_FORBIDDEN");

      const eventsResp = await invokeExpressApp(app, {
        method: "GET",
        url: "/api/wallet/events",
        headers: { authorization: `Bearer ${token}` },
      });
      assert.strictEqual(eventsResp.statusCode, 403);

      // Setup eligible student & aspirant
      const aspirantId = "bbbbbbbb-2222-4222-8222-222222222222";
      (prisma as any).admin_profiles.findFirst = async () => null;
      (prisma as any).user_roles.findMany = async ({ where }: any) => [
        { roles: { code: where?.user_id === aspirantId ? "aspirant" : "student" } },
      ];
      (prisma as any).user_wallets.findUnique = async ({ where }: any) => ({
        id: where?.user_id === aspirantId ? "wal-asp-1" : "wal-stu-1",
        user_id: where?.user_id || studentId,
        role: where?.user_id === aspirantId ? "aspirant" : "student",
        available_balance_paise: 10000n,
        pending_balance_paise: 0n,
        locked_balance_paise: 0n,
        is_frozen: false,
        updated_at: new Date(),
      });

      const createSsePair = (uid: string, role: string) => {
        const req: any = new EventEmitter();
        req.user = { id: uid, role };
        const chunks: string[] = [];
        const res: any = {
          statusCode: 200,
          headersSent: false,
          writableEnded: false,
          headers: {} as Record<string, any>,
          setHeader(k: string, v: any) {
            this.headers[k.toLowerCase()] = v;
          },
          flushHeaders() {
            this.headersSent = true;
          },
          write(chunk: any) {
            chunks.push(String(chunk));
            return true;
          },
          status(code: number) {
            this.statusCode = code;
            return this;
          },
          json(obj: any) {
            chunks.push(JSON.stringify(obj));
            return this;
          },
          end() {
            this.writableEnded = true;
            return this;
          },
        };
        return { req, res, chunks };
      };

      const s1 = createSsePair(studentId, "student");
      const s2 = createSsePair(studentId, "student");
      const sOther = createSsePair(aspirantId, "aspirant");

      await WalletController.streamMyWalletEvents(s1.req, s1.res);
      await WalletController.streamMyWalletEvents(s2.req, s2.res);
      await WalletController.streamMyWalletEvents(sOther.req, sOther.res);

      try {
        assert(s1.chunks.some((c) => c.includes("event: connected")), "Stream 1 must connect");
        assert(s2.chunks.some((c) => c.includes("event: connected")), "Stream 2 must connect");

        (prisma as any).system_settings.findUnique = async () => null;
        (prisma as any).wallet_transactions.findUnique = async () => null;
        let bal = 10000n;
        (prisma as any).$transaction = async (cb: any) =>
          cb({
            wallet_transactions: {
              findUnique: async () => null,
              create: async ({ data }: any) => ({ id: "tx-sse-1", ...data }),
            },
            user_wallets: {
              findUnique: async () => ({
                id: "wal-stu-1",
                user_id: studentId,
                role: "student",
                available_balance_paise: bal,
                pending_balance_paise: 0n,
                locked_balance_paise: 0n,
                is_frozen: false,
              }),
              update: async ({ data }: any) => {
                bal = data.available_balance_paise;
                return { id: "wal-stu-1" };
              },
            },
            wallet_audit_logs: { create: async () => ({ id: "aud-1" }) },
          });

        await WalletService.adminAdjustWallet(adminId, studentId, {
          amountPaise: 2500n,
          direction: "credit",
          reason: "SSE broadcast verification",
          idempotencyKey: "sse-bcast-1",
        });

        assert(
          s1.chunks.some((c) => c.includes("event: wallet_updated") && c.includes(studentId)),
          "Session 1 must receive SSE wallet_updated"
        );
        assert(
          s2.chunks.some((c) => c.includes("event: wallet_updated") && c.includes(studentId)),
          "Session 2 must receive SSE wallet_updated"
        );
        assert(
          !sOther.chunks.some((c) => c.includes("event: wallet_updated")),
          "Other user SSE stream must NOT receive student's events"
        );

        // Disconnect s1 and ensure subsequent adjustment only hits s2
        const s1BeforeCloseCount = s1.chunks.length;
        s1.req.emit("close");

        await WalletService.adminAdjustWallet(adminId, studentId, {
          amountPaise: 1000n,
          direction: "credit",
          reason: "Post disconnect verification",
          idempotencyKey: "sse-bcast-2",
        });

        assert.strictEqual(s1.chunks.length, s1BeforeCloseCount, "Disconnected SSE stream must stop receiving events");
        assert.strictEqual(
          s2.chunks.filter((c) => c.includes("event: wallet_updated")).length,
          2,
          "Active SSE stream 2 must receive second update"
        );
      } finally {
        s1.req.emit("close");
        s2.req.emit("close");
        sOther.req.emit("close");
        restoreAll();
      }
    });

    console.log(`\nSUMMARY: ${passed}/${total} backend integration assertions PASSED.\n`);
  } finally {
    restoreAll();
  }
}

runTests().catch((err) => {
  console.error("Test suite aborted with failure:", err);
  process.exit(1);
});
