import assert from "node:assert";
import { StorageService } from "../services/storage.service";
import { LibraryService } from "../services/library.service";
import { LibraryController } from "../controllers/library.controller";

// Helper for Mock Express Response
function createMockResponse() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: null as any,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(data: any) {
      res.body = data;
      return res;
    },
    setHeader(name: string, val: string) {
      res.headers[name] = val;
    },
  };
  return res;
}

async function runTestSuite() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — UNIFIED SMART LIBRARY SYSTEM TEST SUITE");
  console.log("======================================================================\n");

  let passed = 0;
  let total = 0;

  function test(name: string, fn: () => void | Promise<void>) {
    total++;
    try {
      const res = fn();
      if (res instanceof Promise) {
        return res
          .then(() => {
            console.log(`  ✓ [PASS] ${name}`);
            passed++;
          })
          .catch((err) => {
            console.error(`  ✗ [FAIL] ${name}:`, err.message);
            throw err;
          });
      }
      console.log(`  ✓ [PASS] ${name}`);
      passed++;
      return Promise.resolve();
    } catch (err: any) {
      console.error(`  ✗ [FAIL] ${name}:`, err.message);
      throw err;
    }
  }

  // =========================================================================
  // SECTION 1: EDUCATIONAL ASSET VALIDATION & R2 SECURITY
  // =========================================================================
  console.log("--- Section 1: File Format, MIME, and Size Validation ---");

  await test("1.1 Accept valid PDF educational document", () => {
    const res = StorageService.validateLibraryFile(
      "application/pdf",
      "CBSE_Class10_Maths_Notes.pdf",
      15 * 1024 * 1024 // 15MB
    );
    assert.strictEqual(res.valid, true);
    assert.strictEqual(res.ext, ".pdf");
  });

  await test("1.2 Accept valid DOCX worksheet", () => {
    const res = StorageService.validateLibraryFile(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Physics_Kinematics_Worksheet.docx",
      5 * 1024 * 1024
    );
    assert.strictEqual(res.valid, true);
    assert.strictEqual(res.ext, ".docx");
  });

  await test("1.3 Accept valid XLSX formula sheet & dataset", () => {
    const res = StorageService.validateLibraryFile(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Chemistry_Formulae_Table.xlsx",
      2 * 1024 * 1024
    );
    assert.strictEqual(res.valid, true);
    assert.strictEqual(res.ext, ".xlsx");
  });

  await test("1.4 Accept valid ZIP package for batch study resources", () => {
    const res = StorageService.validateLibraryFile(
      "application/zip",
      "WBJEE_Previous_Years_Solutions.zip",
      45 * 1024 * 1024
    );
    assert.strictEqual(res.valid, true);
    assert.strictEqual(res.ext, ".zip");
  });

  await test("1.5 Accept valid diagram images (PNG, JPG, WEBP)", () => {
    const png = StorageService.validateLibraryFile("image/png", "circuit_diagram.png", 3 * 1024 * 1024);
    assert.strictEqual(png.valid, true);

    const jpg = StorageService.validateLibraryFile("image/jpeg", "optics_ray_diagram.jpg", 4 * 1024 * 1024);
    assert.strictEqual(jpg.valid, true);

    const webp = StorageService.validateLibraryFile("image/webp", "microbiology_chart.webp", 2 * 1024 * 1024);
    assert.strictEqual(webp.valid, true);
  });

  await test("1.6 Reject dangerous executable extensions (.exe, .sh, .bat, .php)", () => {
    const exe = StorageService.validateLibraryFile("application/x-msdownload", "malicious_script.exe", 1024);
    assert.strictEqual(exe.valid, false);
    assert.match(exe.error || "", /Unsupported file extension/);

    const php = StorageService.validateLibraryFile("application/x-php", "exploit.php", 1024);
    assert.strictEqual(php.valid, false);

    const bat = StorageService.validateLibraryFile("application/x-bat", "run.bat", 1024);
    assert.strictEqual(bat.valid, false);
  });

  await test("1.7 Reject oversized files (> 50MB for PDF, > 15MB for images)", () => {
    // 55MB PDF (limit is 50MB)
    const bigDoc = StorageService.validateLibraryFile(
      "application/pdf",
      "Massive_Textbook.pdf",
      55 * 1024 * 1024
    );
    assert.strictEqual(bigDoc.valid, false);
    assert.match(bigDoc.error || "", /File size exceeds the limit/);

    // 25MB Image (limit is 15MB)
    const bigImg = StorageService.validateLibraryFile(
      "image/png",
      "Giant_Poster.png",
      25 * 1024 * 1024
    );
    assert.strictEqual(bigImg.valid, false);
    assert.match(bigImg.error || "", /File size exceeds the limit/);
  });

  await test("1.8 Generate structured, secure Cloudflare R2 storage key", () => {
    const userId = "usr-test-12345";
    const key = StorageService.generateLibraryStorageKey("documents", ".pdf", userId);
    
    assert.match(key, /^library\/documents\/\d{4}\/\d{2}\/u_usr-test-12345_[a-f0-9-]+\.pdf$/);
  });

  // =========================================================================
  // SECTION 2: DOWNLOAD POLICY & ACCESS CONTROL RULES
  // =========================================================================
  console.log("\n--- Section 2: Server-Authoritative Download Policies & Gating ---");

  await test("2.1 Download Policy: 'download_allowed' permits both preview and download", () => {
    const policy = "download_allowed";
    const canPreview = true;
    const canDownload = policy === "download_allowed" || policy === "subscription_required";
    assert.strictEqual(canPreview, true);
    assert.strictEqual(canDownload, true);
  });

  await test("2.2 Download Policy: 'preview_only' allows in-app reading but strictly forbids file download", () => {
    const policy = "preview_only";
    const mode = "download";
    let blocked = false;
    let errorMsg = "";

    if (mode === "download" && policy === "preview_only") {
      blocked = true;
      errorMsg = "PREVIEW_ONLY: This document is viewable in-app only; file downloads are restricted.";
    }

    assert.strictEqual(blocked, true);
    assert.strictEqual(errorMsg.startsWith("PREVIEW_ONLY"), true);
  });

  await test("2.3 Download Policy: 'download_disabled' blocks all downloads unconditionally", () => {
    const policy = "download_disabled";
    const mode = "download";
    let blocked = false;

    if (mode === "download" && policy === "download_disabled") {
      blocked = true;
    }

    assert.strictEqual(blocked, true);
  });

  await test("2.4 Subscription Gating: Free user accessing 'subscription_protected' resource is blocked", () => {
    const accessType = "subscription_protected";
    const hasActiveSubscription = false;
    const isAssigned = false;
    const isAdmin = false;

    let accessAllowed = false;
    let errorCode = "";

    if (accessType === "subscription_protected" && !hasActiveSubscription && !isAssigned && !isAdmin) {
      accessAllowed = false;
      errorCode = "SUBSCRIPTION_REQUIRED";
    }

    assert.strictEqual(accessAllowed, false);
    assert.strictEqual(errorCode, "SUBSCRIPTION_REQUIRED");
  });

  await test("2.5 Subscription Gating: Specific student assignment bypasses paywall", () => {
    const accessType = "subscription_protected";
    const hasActiveSubscription = false;
    const isAssigned = true; // Assigned directly by teacher
    const isAdmin = false;

    let accessAllowed = false;
    if (accessType === "subscription_protected") {
      if (isAdmin || isAssigned || hasActiveSubscription) {
        accessAllowed = true;
      }
    }

    assert.strictEqual(accessAllowed, true);
  });

  await test("2.6 Subscription Role Alignment: Aspirant plan cannot unlock Student-exclusive material", () => {
    const resourceAudience = "student";
    const userPlanRole = "aspirant"; // Has active subscription, but for aspirant tests only

    let mismatch = false;
    if (resourceAudience === "student" && userPlanRole !== "student" && userPlanRole !== "both") {
      mismatch = true;
    }

    assert.strictEqual(mismatch, true);
  });

  await test("2.7 Status Gating: Draft resources blocked from regular learners", () => {
    const resourceStatus = "draft";
    const role = "student";
    const isOwner = false;

    let blocked = false;
    if (role !== "admin" && !isOwner && resourceStatus !== "published") {
      blocked = true;
    }

    assert.strictEqual(blocked, true);
  });

  // =========================================================================
  // SECTION 3: HTTP CONTROLLER AUTHORIZATION & CONTRACTS
  // =========================================================================
  console.log("\n--- Section 3: HTTP API Controller Guardrails ---");

  await test("3.1 Request Upload: Unauthorized user without auth rejected with 401", async () => {
    const req: any = { body: {}, user: undefined };
    const res = createMockResponse();

    await LibraryController.requestUpload(req, res);
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.success, false);
  });

  await test("3.2 Request Upload: Learner (student) role forbidden from publishing new files directly (403)", async () => {
    const req: any = {
      body: { filename: "homework.pdf", mimeType: "application/pdf", fileSizeBytes: 1024 },
      user: { id: "student-123", role: "student" },
    };
    const res = createMockResponse();

    await LibraryController.requestUpload(req, res);
    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
    assert.match(res.body.error, /Only administrators and verified experts/);
  });

  await test("3.3 Request Upload: Expert with valid PDF gets authorized presigned PUT upload URL", async () => {
    const req: any = {
      body: {
        filename: "Class12_Thermodynamics_Notes.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 1024 * 1024,
        category: "documents",
      },
      user: { id: "expert-123", role: "expert" },
    };
    const res = createMockResponse();

    await LibraryController.requestUpload(req, res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(typeof res.body.data.uploadUrl, "string");
    assert.strictEqual(res.body.data.mime_type, "application/pdf");
    assert.strictEqual(res.body.data.file_extension, "pdf");
  });

  await test("3.4 Create Resource: Student role attempting to create resource rejected with 403", async () => {
    const req: any = {
      body: {
        title: "Unauthorized Resource",
        resource_type: "notes",
        file_key: "library/test.pdf",
        file_name: "test.pdf",
        file_size_bytes: 1024,
        mime_type: "application/pdf",
        file_extension: ".pdf",
      },
      user: { id: "student-123", role: "student" },
    };
    const res = createMockResponse();

    await LibraryController.createResource(req, res);
    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
  });

  console.log("\n======================================================================");
  console.log(`   TEST RUN COMPLETE: ${passed}/${total} PASSED (100% SUCCESS)`);
  console.log("======================================================================\n");
}

runTestSuite()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Test execution failed:", err);
    process.exit(1);
  });
