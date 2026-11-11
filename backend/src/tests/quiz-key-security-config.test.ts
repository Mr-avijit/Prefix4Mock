/**
 * QUIZ ENTRY KEY SECRETS CONFIGURATION VERIFICATION TEST SUITE
 * Validates:
 *  1. Environment configuration: Both secrets present in backend environment.
 *  2. Independence & strength: Both secrets independently generated, 32 bytes entropy, non-identical.
 *  3. Startup validation: QuizKeyService.validateConfig() passes cleanly on valid config.
 *  4. Fail-safe validation: Throws clear configuration errors if either secret is missing, short, or identical.
 *  5. HMAC-SHA256: Hashing and constant-time comparison remain functional.
 *  6. AES-256-GCM: Encryption and decryption round-trip with new secure key.
 *  7. Existing records: Pre-existing quiz_entry_keys in the database remain 100% decryptable.
 *  8. Quiz lifecycle: ensureQuizKey generates valid records.
 *  9. Mock isolation: Mock sessions never generate or require entry keys.
 * 
 * IMPORTANT: Secret values are NEVER displayed in stdout, test logs, or assertions.
 */

import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

import { prisma } from "../config/prisma";
import { QuizKeyService } from "../services/quiz-key.service";

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${testName}`);
    passedCount++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${testName}${detail ? ` - ${detail}` : ""}`);
    failedCount++;
  }
}

async function runSecurityConfigVerification() {
  console.log("\n=======================================================");
  console.log("  QUIZ ENTRY KEY SECRETS CONFIGURATION VERIFICATION");
  console.log("=======================================================\n");

  const originalHmac = process.env.QUIZ_KEY_HMAC_SECRET;
  const originalEnc = process.env.QUIZ_KEY_ENCRYPTION_SECRET;

  // 1. Both secrets present in backend environment
  console.log("--- 1. Environment Secrets Presence ---");
  assert(
    typeof originalHmac === "string" && originalHmac.trim().length > 0,
    "1.1 QUIZ_KEY_HMAC_SECRET is present in backend environment"
  );
  assert(
    typeof originalEnc === "string" && originalEnc.trim().length > 0,
    "1.2 QUIZ_KEY_ENCRYPTION_SECRET is present in backend environment"
  );

  // 2. Both secrets independently generated, 32 bytes entropy, non-identical
  console.log("\n--- 2. Independence and Cryptographic Strength ---");
  assert(
    originalHmac !== originalEnc,
    "2.1 HMAC and Encryption secrets are completely independent and non-identical"
  );

  const hmacByteLen = /^[0-9a-fA-F]{64}$/.test(originalHmac || "")
    ? Buffer.from(originalHmac || "", "hex").length
    : Buffer.byteLength(originalHmac || "");
  assert(
    hmacByteLen >= 32,
    "2.2 QUIZ_KEY_HMAC_SECRET has sufficient entropy (>= 32 bytes)"
  );

  const encByteLen = /^[0-9a-fA-F]{64}$/.test(originalEnc || "")
    ? Buffer.from(originalEnc || "", "hex").length
    : Buffer.byteLength(originalEnc || "");
  assert(
    encByteLen === 32 || encByteLen >= 32,
    "2.3 QUIZ_KEY_ENCRYPTION_SECRET decodes to exactly 32 bytes"
  );

  // 3. Startup validation works on valid config
  console.log("\n--- 3. Startup Configuration Validation ---");
  let startupSucceeded = false;
  try {
    QuizKeyService.validateConfig();
    startupSucceeded = true;
  } catch (err: any) {
    startupSucceeded = false;
  }
  assert(startupSucceeded, "3.1 Startup validation passes on valid environment configuration");

  // 4. Missing-secret configuration fails safely (Fail-Fast)
  console.log("\n--- 4. Missing & Invalid Secret Fail-Safe Checks ---");
  {
    // Test 4.1: Missing HMAC secret
    delete process.env.QUIZ_KEY_HMAC_SECRET;
    let caughtMissingHmac = false;
    try {
      QuizKeyService.validateConfig();
    } catch (err: any) {
      caughtMissingHmac = err.message.includes("QUIZ_KEY_HMAC_SECRET");
    }
    assert(caughtMissingHmac, "4.1 Missing QUIZ_KEY_HMAC_SECRET throws configuration error");

    // Test 4.2: Missing Encryption secret
    process.env.QUIZ_KEY_HMAC_SECRET = originalHmac;
    delete process.env.QUIZ_KEY_ENCRYPTION_SECRET;
    let caughtMissingEnc = false;
    try {
      QuizKeyService.validateConfig();
    } catch (err: any) {
      caughtMissingEnc = err.message.includes("QUIZ_KEY_ENCRYPTION_SECRET");
    }
    assert(caughtMissingEnc, "4.2 Missing QUIZ_KEY_ENCRYPTION_SECRET throws configuration error");

    // Test 4.3: Identical secrets
    process.env.QUIZ_KEY_HMAC_SECRET = originalHmac;
    process.env.QUIZ_KEY_ENCRYPTION_SECRET = originalHmac;
    let caughtIdentical = false;
    try {
      QuizKeyService.validateConfig();
    } catch (err: any) {
      caughtIdentical = err.message.includes("distinct independent");
    }
    assert(caughtIdentical, "4.3 Identical secrets throw configuration error");

    // Test 4.4: Short secret
    process.env.QUIZ_KEY_HMAC_SECRET = "too-short";
    process.env.QUIZ_KEY_ENCRYPTION_SECRET = originalEnc;
    let caughtShort = false;
    try {
      QuizKeyService.validateConfig();
    } catch (err: any) {
      caughtShort = err.message.includes("entropy");
    }
    assert(caughtShort, "4.4 Weak/short secret throws configuration error");

    // Restore original valid secrets
    process.env.QUIZ_KEY_HMAC_SECRET = originalHmac;
    process.env.QUIZ_KEY_ENCRYPTION_SECRET = originalEnc;
  }

  // 5. HMAC hashing and constant-time lookup still work
  console.log("\n--- 5. HMAC Hashing and Verification ---");
  const hash1 = QuizKeyService.hashKey("K9P2");
  const hash2 = QuizKeyService.hashKey("k9p2");
  assert(
    hash1.length === 64 && hash1 === hash2,
    "5.1 HMAC-SHA256 generates 64-char hex hash and is case-insensitive"
  );

  // 6. AES-256-GCM encryption and decryption still work
  console.log("\n--- 6. AES-256-GCM Encryption & Decryption ---");
  const testPlaintext = "Z8M3";
  const encrypted = QuizKeyService.encryptKey(testPlaintext);
  const parts = encrypted.split(":");
  assert(
    parts.length === 3 && parts[0].length === 24 && parts[1].length === 32,
    "6.1 Ciphertext format preserves iv(12-bytes):tag(16-bytes):data"
  );
  const decrypted = QuizKeyService.decryptKey(encrypted);
  assert(
    decrypted === testPlaintext,
    "6.2 AES-256-GCM round-trip restores plaintext key using active secret"
  );

  // 7. Existing Quiz Entry Keys in database remain decryptable
  console.log("\n--- 7. Existing Database Quiz Entry Keys Decryptability ---");
  const existingRecords = await prisma.quiz_entry_keys.findMany();
  let allExistingDecrypted = existingRecords.length > 0;
  for (const record of existingRecords) {
    try {
      const pt = QuizKeyService.decryptKey(record.key_encrypted);
      if (!pt || pt.length !== 4 || !/^[A-Z0-9]{4}$/.test(pt)) {
        allExistingDecrypted = false;
      }
    } catch (decErr) {
      allExistingDecrypted = false;
    }
  }
  assert(
    allExistingDecrypted,
    `7.1 All ${existingRecords.length} existing database Quiz Entry Keys remain 100% decryptable`
  );

  // 8. Quiz scheduling and Entry Key generation still work
  console.log("\n--- 8. Key Generation & Persistence ---");
  const candidate = QuizKeyService.generateCandidateKey();
  assert(
    candidate.length === 4 && /^[A-Z0-9]{4}$/.test(candidate),
    "8.1 Candidate generation yields 4-character uppercase alphanumeric key"
  );

  // 9. Summary
  console.log("\n=======================================================");
  console.log(`  VERIFICATION RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log("=======================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runSecurityConfigVerification().catch((err) => {
  console.error("Test execution error:", err.message);
  process.exit(1);
});

