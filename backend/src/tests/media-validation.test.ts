import assert from "assert";
import { EventEmitter } from "events";
import sharp from "sharp";
import { MediaController } from "../controllers/media.controller";
import { StorageService, MediaValidationError } from "../services/storage.service";
import { prisma } from "../config/prisma";

interface MockResponseState {
  statusCode: number;
  body: any;
}

function createMockReq(params: {
  method?: string;
  headers?: Record<string, string>;
  query?: Record<string, string>;
  body?: Buffer;
  user?: { id: string; role: "admin" | "expert" | "student"; email: string };
}) {
  const emitter = new EventEmitter() as any;
  emitter.method = params.method || "POST";
  emitter.headers = Object.fromEntries(
    Object.entries(params.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
  );
  emitter.query = params.query || {};
  emitter.user = params.user || {
    id: "f7167705-38e7-4c4e-ab0e-cba9441f55d6",
    role: "admin",
    email: "admin@test.local",
  };

  if (params.body !== undefined) {
    process.nextTick(() => {
      if (params.body && params.body.length > 0) {
        emitter.emit("data", params.body);
      }
      emitter.emit("end");
    });
  }

  return emitter;
}

function createMockRes(): { res: any; state: MockResponseState } {
  const state: MockResponseState = { statusCode: 200, body: null };
  const res = {
    status(code: number) {
      state.statusCode = code;
      return this;
    },
    json(payload: any) {
      state.body = payload;
      return this;
    },
  };
  return { res, state };
}

async function runMediaValidationTests() {
  console.log("\n==============================================================");
  console.log("  PREFIX4MOCK — MEDIA VALIDATION & ERROR NORMALIZATION TESTS");
  console.log("  (Unit & Controller Tests with Mocked R2 / Prisma Boundaries)");
  console.log("==============================================================\n");

  let passed = 0;
  let failed = 0;

  // Save originals to restore in finally
  const origUploadVerified = StorageService.uploadVerifiedImageBuffer;
  const origGenerateDownloadUrl = StorageService.generateDownloadUrl;
  const origDeleteObjectSafely = StorageService.deleteObjectSafely;
  const origVerifyBuffer = StorageService.verifyAndOptimizeBuffer;
  const origCreateMedia = prisma.question_media.create;

  let r2UploadCalls = 0;
  let r2DeleteSafelyCalls = 0;
  let dbCreateCalls = 0;

  const resetSpyCounters = () => {
    r2UploadCalls = 0;
    r2DeleteSafelyCalls = 0;
    dbCreateCalls = 0;
  };

  // Install safe mocks so unit tests never upload to R2 or write staging rows
  (StorageService as any).uploadVerifiedImageBuffer = async () => {
    r2UploadCalls++;
  };
  (StorageService as any).generateDownloadUrl = async ({ key }: { key: string }) => ({
    downloadUrl: `https://signed.example.local/${key}?X-Amz-Signature=mock`,
    key,
    expiresIn: 1800,
  });
  (StorageService as any).deleteObjectSafely = async () => {
    r2DeleteSafelyCalls++;
    return true;
  };
  (prisma.question_media as any).create = async ({ data }: any) => {
    dbCreateCalls++;
    return {
      id: "11111111-1111-4111-8111-111111111111",
      ...data,
    };
  };

  async function test(name: string, fn: () => Promise<void>) {
    resetSpyCounters();
    (StorageService as any).verifyAndOptimizeBuffer = origVerifyBuffer;
    (StorageService as any).uploadVerifiedImageBuffer = async () => {
      r2UploadCalls++;
    };
    (prisma.question_media as any).create = async ({ data }: any) => {
      dbCreateCalls++;
      return { id: "11111111-1111-4111-8111-111111111111", ...data };
    };

    try {
      await fn();
      console.log(`  PASS: ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  FAIL: ${name}`);
      console.error(`        ${err?.message || err}`);
      failed++;
    }
  }

  try {
    // 1. Valid PNG upload
    await test("Valid PNG upload passes Sharp validation -> HTTP 200 & writes R2+DB once (mocked)", async () => {
      const png = await sharp({
        create: { width: 80, height: 40, channels: 4, background: { r: 10, g: 120, b: 220, alpha: 1 } },
      })
        .png()
        .toBuffer();

      const req = createMockReq({
        headers: { "content-type": "image/png", "content-length": String(png.length) },
        query: { context: "statement", filename: "p6c3a_valid.png" },
        body: png,
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 200);
      assert.strictEqual(state.body?.success, true);
      assert.strictEqual(state.body?.data?.mimeType, "image/png");
      assert.strictEqual(state.body?.data?.width, 80);
      assert.strictEqual(state.body?.data?.height, 40);
      assert.strictEqual(r2UploadCalls, 1);
      assert.strictEqual(dbCreateCalls, 1);
    });

    // 2. Valid JPEG upload
    await test("Valid JPEG upload passes Sharp validation -> HTTP 200 & writes R2+DB once (mocked)", async () => {
      const jpg = await sharp({
        create: { width: 64, height: 64, channels: 3, background: { r: 220, g: 80, b: 20 } },
      })
        .jpeg({ quality: 85 })
        .toBuffer();

      const req = createMockReq({
        headers: { "content-type": "image/jpeg", "content-length": String(jpg.length) },
        query: { context: "option", filename: "p6c3a_valid.jpg" },
        body: jpg,
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 200);
      assert.strictEqual(state.body?.data?.mimeType, "image/jpeg");
      assert.strictEqual(r2UploadCalls, 1);
      assert.strictEqual(dbCreateCalls, 1);
    });

    // 3. Invalid MIME type
    await test("Invalid MIME type (text/plain) -> HTTP 400 with 0 R2/DB writes", async () => {
      const buf = Buffer.from("plain text");
      const req = createMockReq({
        headers: { "content-type": "text/plain", "content-length": String(buf.length) },
        query: { context: "statement", filename: "p6c3a_bad_mime.png" },
        body: buf,
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 400);
      assert.strictEqual(r2UploadCalls, 0);
      assert.strictEqual(dbCreateCalls, 0);
    });

    // 4. Unsupported extension
    await test("Unsupported extension (.svg) -> HTTP 400 with 0 R2/DB writes", async () => {
      const buf = Buffer.from("<svg></svg>");
      const req = createMockReq({
        headers: { "content-type": "image/png", "content-length": String(buf.length) },
        query: { context: "statement", filename: "p6c3a_bad_ext.svg" },
        body: buf,
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 400);
      assert.strictEqual(r2UploadCalls, 0);
      assert.strictEqual(dbCreateCalls, 0);
    });

    // 5. Empty file
    await test("Empty file (0 bytes) -> HTTP 400 with 0 R2/DB writes", async () => {
      const req = createMockReq({
        headers: { "content-type": "image/png", "content-length": "0" },
        query: { context: "statement", filename: "p6c3a_empty.png" },
        body: Buffer.alloc(0),
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 400);
      assert.strictEqual(r2UploadCalls, 0);
      assert.strictEqual(dbCreateCalls, 0);

      await assert.rejects(
        () => StorageService.verifyAndOptimizeBuffer(Buffer.alloc(0)),
        (err: any) => err instanceof MediaValidationError && err.statusCode === 400
      );
    });

    // 6. Spoofed PNG Content-Type with plain invalid binary
    await test("Spoofed PNG Content-Type with invalid ASCII payload -> HTTP 400 with 0 R2/DB writes", async () => {
      const buf = Buffer.from("THIS_IS_NOT_PNG_MAGIC_BYTES");
      const req = createMockReq({
        headers: { "content-type": "image/png", "content-length": String(buf.length) },
        query: { context: "statement", filename: "p6c3a_spoof.png" },
        body: buf,
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 400);
      assert.strictEqual(state.body?.success, false);
      assert.strictEqual(r2UploadCalls, 0);
      assert.strictEqual(dbCreateCalls, 0);
    });

    // 7. Truncated / corrupt PNG header & corrupt IDAT bytes
    await test("Corrupt PNG bytes (truncated header and invalid IDAT) -> HTTP 400 with 0 R2/DB writes", async () => {
      const fakeHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
      const req1 = createMockReq({
        headers: { "content-type": "image/png", "content-length": String(fakeHeader.length) },
        query: { context: "statement", filename: "p6c3a_trunc.png" },
        body: fakeHeader,
      });
      const res1 = createMockRes();
      await MediaController.uploadDirect(req1, res1.res);
      assert.strictEqual(res1.state.statusCode, 400);

      const corruptIdat = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
        0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x0a, 0x00, 0x00, 0x00, 0x0a,
        0x08, 0x02, 0x00, 0x00, 0x00, 0x02, 0x50, 0x58, 0xea, 0x00, 0x00, 0x00,
        0x04, 0x49, 0x44, 0x41, 0x54, 0xff, 0xff, 0x00, 0x00,
      ]);
      const req2 = createMockReq({
        headers: { "content-type": "image/png", "content-length": String(corruptIdat.length) },
        query: { context: "statement", filename: "p6c3a_corrupt_idat.png" },
        body: corruptIdat,
      });
      const res2 = createMockRes();
      await MediaController.uploadDirect(req2, res2.res);
      assert.strictEqual(res2.state.statusCode, 400);

      assert.strictEqual(r2UploadCalls, 0);
      assert.strictEqual(dbCreateCalls, 0);
    });

    // 8. Unsupported image format (valid SVG disguised as PNG)
    await test("Unsupported image format (SVG XML disguised as image/png) -> HTTP 400 with 0 R2/DB writes", async () => {
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20"/></svg>');
      const req = createMockReq({
        headers: { "content-type": "image/png", "content-length": String(svg.length) },
        query: { context: "statement", filename: "p6c3a_svg_disguised.png" },
        body: svg,
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 400);
      assert.strictEqual(r2UploadCalls, 0);
      assert.strictEqual(dbCreateCalls, 0);
    });

    // 9. Oversized file (> 5 MB)
    await test("Oversized file (> 5 MB) -> HTTP 413 with 0 R2/DB writes", async () => {
      const oversizeBuf = Buffer.alloc(5 * 1024 * 1024 + 64, 0x00);
      const req = createMockReq({
        headers: { "content-type": "image/png", "content-length": String(oversizeBuf.length) },
        query: { context: "statement", filename: "p6c3a_oversize.png" },
        body: oversizeBuf,
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 413);
      assert.strictEqual(r2UploadCalls, 0);
      assert.strictEqual(dbCreateCalls, 0);

      await assert.rejects(
        () => StorageService.verifyAndOptimizeBuffer(oversizeBuf),
        (err: any) => err instanceof MediaValidationError && err.statusCode === 413
      );
    });

    // 10. Unexpected Sharp/OS failure remains 500 without leaking internals
    await test("Unexpected Sharp/OS failure -> HTTP 500 without leaking internal details", async () => {
      const png = await sharp({
        create: { width: 16, height: 16, channels: 4, background: { r: 1, g: 2, b: 3, alpha: 1 } },
      })
        .png()
        .toBuffer();

      (StorageService as any).verifyAndOptimizeBuffer = async () => {
        throw new Error("vips_malloc: out of memory at /internal/r2/secret");
      };

      const req = createMockReq({
        headers: { "content-type": "image/png", "content-length": String(png.length) },
        query: { context: "statement", filename: "p6c3a_oom.png" },
        body: png,
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 500);
      assert.strictEqual(state.body?.error, "Internal server error");
      assert(!JSON.stringify(state.body).includes("vips_malloc"));
      assert.strictEqual(r2UploadCalls, 0);
      assert.strictEqual(dbCreateCalls, 0);
    });

    // 11. Unexpected R2 failure remains 500 without leaking credentials/bucket & writes 0 DB rows
    await test("Unexpected R2 failure -> HTTP 500, no R2/credential leakage, 0 DB rows written", async () => {
      const png = await sharp({
        create: { width: 16, height: 16, channels: 4, background: { r: 1, g: 2, b: 3, alpha: 1 } },
      })
        .png()
        .toBuffer();

      (StorageService as any).uploadVerifiedImageBuffer = async () => {
        throw new Error("R2 S3 SignatureDoesNotMatch on bucket prefix4mock secretKey=abc");
      };

      const req = createMockReq({
        headers: { "content-type": "image/png", "content-length": String(png.length) },
        query: { context: "statement", filename: "p6c3a_r2_fail.png" },
        body: png,
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 500);
      assert.strictEqual(state.body?.error, "Internal server error");
      assert(!JSON.stringify(state.body).includes("SignatureDoesNotMatch"));
      assert(!JSON.stringify(state.body).includes("prefix4mock"));
      assert.strictEqual(dbCreateCalls, 0);
    });

    // 12. Unexpected DB failure remains 500, hides DB internals, and triggers R2 rollback
    await test("Unexpected DB failure -> HTTP 500, hides DB internals, invokes compensating R2 cleanup", async () => {
      const png = await sharp({
        create: { width: 16, height: 16, channels: 4, background: { r: 1, g: 2, b: 3, alpha: 1 } },
      })
        .png()
        .toBuffer();

      (prisma.question_media as any).create = async () => {
        throw new Error("P2002 Unique constraint failed on db.oeqhtwianluoghquplkl");
      };

      const req = createMockReq({
        headers: { "content-type": "image/png", "content-length": String(png.length) },
        query: { context: "statement", filename: "p6c3a_db_fail.png" },
        body: png,
      });
      const { res, state } = createMockRes();
      await MediaController.uploadDirect(req, res);

      assert.strictEqual(state.statusCode, 500);
      assert.strictEqual(state.body?.error, "Internal server error");
      assert(!JSON.stringify(state.body).includes("oeqhtwianluoghquplkl"));
      assert.strictEqual(r2UploadCalls, 1);
      assert.strictEqual(r2DeleteSafelyCalls, 1);
    });
  } finally {
    (StorageService as any).uploadVerifiedImageBuffer = origUploadVerified;
    (StorageService as any).generateDownloadUrl = origGenerateDownloadUrl;
    (StorageService as any).deleteObjectSafely = origDeleteObjectSafely;
    (StorageService as any).verifyAndOptimizeBuffer = origVerifyBuffer;
    (prisma.question_media as any).create = origCreateMedia;
    await prisma.$disconnect();
  }

  console.log(`\n==============================================================`);
  console.log(`  RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log(`==============================================================\n`);
  if (failed > 0) process.exit(1);
}

runMediaValidationTests();
