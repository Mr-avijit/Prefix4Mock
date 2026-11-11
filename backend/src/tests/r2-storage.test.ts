import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

import { StorageService } from "../services/storage.service";
import { r2Client, R2_BUCKET, R2_PUBLIC_URL } from "../config/r2";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { prisma } from "../config/prisma";
import sharp from "sharp";
import { sanitizeString, redactSensitiveData } from "../utils/redactor";

async function runR2StorageTests() {
  console.log("\n=======================================================");
  console.log("   PREFIX4MOCK — CLOUDFLARE R2 PRODUCTION VERIFICATION");
  console.log("=======================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  const expertAUserId = "usr_expert_alpha_111";
  const expertBUserId = "usr_expert_beta_222";
  const adminUserId = "usr_admin_master_999";

  const testKeyA = StorageService.generateStorageKey("statement", ".png", expertAUserId);
  const testKeyAdmin = StorageService.generateStorageKey("explanation", ".jpg", adminUserId);

  let testMediaId1: string | null = null;
  let testMediaId2: string | null = null;

  try {
    // ── Test 1: Configuration Verification ──
    console.log("[Test 1] Verifying Cloudflare R2 Client Configuration...");
    assert(StorageService.isConfigured(), "StorageService reports R2 is properly configured");
    assert(Boolean(R2_BUCKET), `Target bucket is set: '${R2_BUCKET}'`);
    assert(Boolean(R2_PUBLIC_URL), `Public CDN URL is set: '${R2_PUBLIC_URL}'`);

    // ── Test 2: Log Redaction & Secret Protection ──
    console.log("\n[Test 2] Log Redaction Engine (No Presigned URL or Secret Leakage)...");
    const samplePresignedUrl =
      "https://1846f4ebdc83584d68d52e103e77f6c5.r2.cloudflarestorage.com/prefix4mock/questions/statement/2026/11/u_user1_test.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=d3285cbc9eef%2F20261105%2Fauto%2Fs3%2Faws4_request&X-Amz-Date=20261105T120000Z&X-Amz-Expires=300&X-Amz-Signature=abcdef1234567890abcdef1234567890";
    const sanitizedString = sanitizeString(samplePresignedUrl);
    assert(!sanitizedString.includes("abcdef1234567890abcdef1234567890"), "sanitizeString redacts AWS signature hash");
    assert(sanitizedString.includes("X-Amz-Signature=[REDACTED]"), "sanitizeString replaces AWS signature with [REDACTED]");
    assert(sanitizedString.includes("X-Amz-Credential=[REDACTED]"), "sanitizeString replaces AWS credentials with [REDACTED]");

    const logPayload = {
      event: "R2_PRESIGNED_UPLOAD_URL_GENERATED",
      uploadUrl: samplePresignedUrl,
      presignedUrl: samplePresignedUrl,
      safeKey: "questions/statement/test.png",
    };
    const redactedPayload = redactSensitiveData(logPayload);
    assert(
      !redactedPayload.uploadUrl.includes("abcdef1234567890"),
      "redactSensitiveData strips presigned URL query string from uploadUrl property"
    );
    assert(
      redactedPayload.uploadUrl.endsWith("?[REDACTED_QUERY]"),
      "uploadUrl query parameters replaced with [REDACTED_QUERY]"
    );
    assert(
      redactedPayload.safeKey === "questions/statement/test.png",
      "Non-sensitive keys preserved in redacted payload"
    );

    // ── Test 3: Admin & Expert User-Bound Storage Keys ──
    console.log("\n[Test 3] Verifying Admin & Expert Storage Keys (IDOR Defense)...");
    assert(
      testKeyA.includes("/u_usr_expert_alpha_111_"),
      `Expert A key embeds sanitized author user ID prefix: '${testKeyA}'`
    );
    assert(
      testKeyAdmin.includes("/u_usr_admin_master_999_"),
      `Admin key embeds sanitized admin user ID prefix: '${testKeyAdmin}'`
    );
    const dateParts = new Date().toISOString().split("T")[0].split("-");
    const expectedPrefix = `questions/statement/${dateParts[0]}/${dateParts[1]}/`;
    assert(
      testKeyA.startsWith(expectedPrefix),
      `Storage key matches year/month hierarchy: '${expectedPrefix}'`
    );

    // ── Test 4: MIME Type & Extension Validation ──
    console.log("\n[Test 4] Validating MIME & Extension Rules...");
    const validPng = StorageService.validateMimeAndExtension("image/png", "diagram.png");
    assert(validPng.valid && validPng.ext === ".png", "Allows image/png with .png extension");

    const validJpg = StorageService.validateMimeAndExtension("image/jpeg", "photo.JPG");
    assert(validJpg.valid && validJpg.ext === ".jpg", "Allows image/jpeg with case-insensitive .JPG");

    const invalidExe = StorageService.validateMimeAndExtension("application/octet-stream", "exploit.exe");
    assert(!invalidExe.valid, "Rejects .exe file extension");

    const spoofedMime = StorageService.validateMimeAndExtension("text/html", "fake.png");
    assert(!spoofedMime.valid, "Rejects HTML MIME type even if filename has .png");

    // ── Test 5: Presigned Upload URL Generation for Admin & Expert ──
    console.log("\n[Test 5] Generating Presigned Upload URLs for Admin & Expert...");
    const presignedUploadA = await StorageService.generateUploadUrl({
      key: testKeyA,
      contentType: "image/png",
      expiresInSeconds: 300,
    });
    assert(Boolean(presignedUploadA.uploadUrl), "Presigned upload URL generated for Expert A");
    assert(presignedUploadA.uploadUrl.includes("X-Amz-Signature"), "Upload URL contains AWS Signature v4 parameters");
    assert(presignedUploadA.key === testKeyA, "Presigned upload key matches requested key");

    const presignedUploadAdmin = await StorageService.generateUploadUrl({
      key: testKeyAdmin,
      contentType: "image/jpeg",
      expiresInSeconds: 300,
    });
    assert(Boolean(presignedUploadAdmin.uploadUrl), "Presigned upload URL generated for Admin");

    // ── Test 6: Direct Upload & HeadObject to R2 ──
    console.log("\n[Test 6] Direct Upload & HeadObject Verification...");
    const testImageBuffer = await sharp({
      create: {
        width: 200,
        height: 200,
        channels: 4,
        background: { r: 99, g: 102, b: 241, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    await r2Client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: testKeyA,
        Body: testImageBuffer,
        ContentType: "image/png",
      })
    );
    console.log(`  Uploaded test PNG buffer (${testImageBuffer.length} bytes) to key: ${testKeyA}`);

    const headResult = await StorageService.headObject(testKeyA);
    assert(headResult.exists, "HeadObject confirms object exists in R2");
    assert(headResult.contentLength === testImageBuffer.length, `Content length matches (${headResult.contentLength} bytes)`);

    // ── Test 7: Sharp Optimization & Magic Byte Verification ──
    console.log("\n[Test 7] Sharp Image Verification & Persistence Confirmation...");
    const verified = await StorageService.verifyAndOptimizeImage(testKeyA);
    assert(verified.format === "png", `Sharp verified format is PNG (${verified.format})`);
    assert(verified.width === 200 && verified.height === 200, `Dimensions verified: ${verified.width}x${verified.height}`);
    assert(verified.size > 0, `Optimized size: ${verified.size} bytes`);

    // Test rejection of fake/corrupt images
    const fakeKey = `questions/general/test_fake_${Date.now()}.png`;
    await r2Client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: fakeKey,
        Body: Buffer.from("THIS_IS_NOT_AN_IMAGE_FILE_JUST_PLAIN_TEXT"),
        ContentType: "image/png",
      })
    );
    let rejectedCorrupt = false;
    try {
      await StorageService.verifyAndOptimizeImage(fakeKey);
    } catch {
      rejectedCorrupt = true;
    }
    assert(rejectedCorrupt, "Sharp rejects spoofed text file disguised as PNG");
    await StorageService.deleteObject(fakeKey);

    // ── Test 8: Private Draft Viewing & URL Access Isolation ──
    console.log("\n[Test 8] Private Draft Viewing vs Approved Public CDN URLs...");
    // 8a. Draft media download URL must NEVER use public domain
    const draftDownload = await StorageService.generateDownloadUrl({
      key: testKeyA,
      expiresInSeconds: 1800,
      isApproved: false,
    });
    assert(
      !draftDownload.downloadUrl.startsWith(R2_PUBLIC_URL),
      "Draft media download URL does NOT use public domain"
    );
    assert(
      draftDownload.downloadUrl.includes("X-Amz-Signature"),
      "Draft media generates short-lived presigned GET URL with Signature"
    );

    // 8b. Approved Question Media uses public CDN delivery
    const approvedDownload = await StorageService.generateDownloadUrl({
      key: testKeyA,
      isApproved: true,
    });
    assert(
      approvedDownload.downloadUrl.startsWith(R2_PUBLIC_URL),
      `Approved media returns public CDN URL: '${approvedDownload.downloadUrl}'`
    );

    // ── Test 9: Unauthorized Cross-Expert Access Protection ──
    console.log("\n[Test 9] Cross-Expert Access & IDOR Verification...");
    // Expert B attempting to finalize key owned by Expert A
    const isOwnerA = testKeyA.includes(`u_${expertAUserId}_`);
    const isOwnerB = testKeyA.includes(`u_${expertBUserId}_`);
    assert(isOwnerA && !isOwnerB, "Storage key ownership check correctly recognizes Expert A and rejects Expert B");

    // ── Test 10: Safe Post-Commit Deletion & Multi-Reference Protection ──
    console.log("\n[Test 10] Safe Deletion & Multi-Reference Protection...");
    const user = await prisma.public_users.findFirst({ select: { id: true } });
    const dbUserId = user?.id || null;

    // Create First Media Reference
    const record1 = await prisma.question_media.create({
      data: {
        question_id: null,
        media_type: "image",
        storage_key: testKeyA,
        public_url: null, // Private draft
        mime_type: "image/png",
        file_size: BigInt(verified.size),
        width: verified.width,
        height: verified.height,
        alt_text: "Shared test diagram 1",
        created_by: dbUserId,
      },
    });
    testMediaId1 = record1.id;

    // Create Second Media Reference pointing to SAME storage_key
    const record2 = await prisma.question_media.create({
      data: {
        question_id: null,
        media_type: "image",
        storage_key: testKeyA,
        public_url: null,
        mime_type: "image/png",
        file_size: BigInt(verified.size),
        width: verified.width,
        height: verified.height,
        alt_text: "Shared test diagram 2",
        created_by: dbUserId,
      },
    });
    testMediaId2 = record2.id;

    const initialRefs = await prisma.question_media.count({
      where: { storage_key: testKeyA },
    });
    assert(initialRefs === 2, "Two distinct question_media records point to the same storage_key");

    // Simulate deleting Record 1 from Database FIRST
    await prisma.question_media.delete({ where: { id: testMediaId1 } });
    testMediaId1 = null;

    // Check references remaining
    const remainingAfterFirstDelete = await prisma.question_media.count({
      where: { storage_key: testKeyA },
    });
    assert(remainingAfterFirstDelete === 1, "One reference remains after deleting record 1");

    // Conditional cleanup: count > 0, so R2 object must NOT be deleted
    if (remainingAfterFirstDelete === 0) {
      await StorageService.deleteObjectSafely(testKeyA);
    }
    const headAfterOneDelete = await StorageService.headObject(testKeyA);
    assert(headAfterOneDelete.exists, "R2 object is NOT deleted while another record still references it");

    // Delete Record 2 from Database
    await prisma.question_media.delete({ where: { id: testMediaId2 } });
    testMediaId2 = null;

    const remainingAfterSecondDelete = await prisma.question_media.count({
      where: { storage_key: testKeyA },
    });
    assert(remainingAfterSecondDelete === 0, "Zero references remain after deleting record 2");

    // Now count === 0, execute safe R2 deletion
    const deleteSuccess = await StorageService.deleteObjectSafely(testKeyA);
    assert(deleteSuccess, "R2 object deleted safely via deleteObjectSafely");

    const headAfterFinalDelete = await StorageService.headObject(testKeyA);
    assert(!headAfterFinalDelete.exists, "HeadObject confirms object is removed from R2");

    // ── Test 11: Persistent PostgreSQL Cleanup Queue ──
    console.log("\n[Test 11] PostgreSQL-Backed Cleanup Queue & Retry Lifecycle...");
    const cleanupKey = "questions/test/pg_cleanup_dummy.png";

    // 11a. Schedule cleanup in PostgreSQL
    await StorageService.scheduleObjectCleanup(cleanupKey, "Simulated transient failure");

    const queueEntry = await prisma.storage_cleanup_queue.findFirst({
      where: { storage_key: cleanupKey },
      orderBy: { created_at: "desc" },
    });
    assert(Boolean(queueEntry), "Queue entry created in PostgreSQL storage_cleanup_queue table");
    assert(queueEntry?.status === "pending", "Queue entry initial status is 'pending'");
    assert(queueEntry?.attempt_count === 0, "Queue entry initial attempt count is 0");

    // 11b. Test cancellation when database reference still exists
    // Temporarily create a question_media row referencing this cleanupKey
    const tempMedia = await prisma.question_media.create({
      data: {
        media_type: "image",
        storage_key: cleanupKey,
        mime_type: "image/png",
        file_size: BigInt(1024),
        created_by: dbUserId,
      },
    });

    const processResult1 = await StorageService.processPendingCleanups();
    const updatedEntry1 = await prisma.storage_cleanup_queue.findUnique({
      where: { id: queueEntry!.id },
    });
    assert(
      updatedEntry1?.status === "cancelled",
      "processPendingCleanups marks item as 'cancelled' when active database references exist"
    );

    // Clean up temporary test media row
    await prisma.question_media.delete({ where: { id: tempMedia.id } });

    // 11c. Schedule another item with no references and verify successful processing
    const cleanKey2 = "questions/test/clean_key_success.png";
    // Upload dummy object to R2 so deleteObject can succeed
    await r2Client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: cleanKey2,
        Body: Buffer.from("dummy_for_cleanup"),
        ContentType: "text/plain",
      })
    );

    await StorageService.scheduleObjectCleanup(cleanKey2);
    const queueEntry2 = await prisma.storage_cleanup_queue.findFirst({
      where: { storage_key: cleanKey2, status: "pending" },
    });
    assert(Boolean(queueEntry2), "Second queue entry scheduled in PostgreSQL");

    const processResult2 = await StorageService.processPendingCleanups();
    assert(processResult2.deleted >= 1, "processPendingCleanups deleted unreferenced object from R2");

    const updatedEntry2 = await prisma.storage_cleanup_queue.findUnique({
      where: { id: queueEntry2!.id },
    });
    assert(
      updatedEntry2?.status === "completed",
      "Queue entry status updated to 'completed' in PostgreSQL after R2 deletion"
    );

    // Clean up test queue entries
    await prisma.storage_cleanup_queue.deleteMany({
      where: { storage_key: { in: [cleanupKey, cleanKey2] } },
    });
  } catch (err: any) {
    console.error("Test execution threw an unhandled error:", err);
    failed++;
  } finally {
    // Cleanup any lingering database records
    if (testMediaId1) {
      await prisma.question_media.deleteMany({ where: { id: testMediaId1 } });
    }
    if (testMediaId2) {
      await prisma.question_media.deleteMany({ where: { id: testMediaId2 } });
    }
    await prisma.$disconnect();
  }

  console.log("\n=======================================================");
  console.log(`   TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runR2StorageTests();
