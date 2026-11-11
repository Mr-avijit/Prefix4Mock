/**
 * DISTRIBUTED REFRESH TOKEN ROTATION SECURITY AUDIT SUITE
 * 
 * Verifies the 10 strict distributed security invariants:
 *  1. Same-process concurrent refresh
 *  2. Concurrent refresh across independent backend processes (zero shared memory)
 *  3. Refresh after backend restart within the 60s grace window
 *  4. Refresh after backend restart outside the grace window (genuine reuse detection)
 *  5. Legitimate delayed tab requests
 *  6. Genuine stolen-token replay
 *  7. Refresh-token reuse after the grace period
 *  8. Database transaction and locking correctness
 *  9. No dangling client cookie can be issued
 * 10. No legitimate refresh request causes false session-family revocation
 */

import crypto from "crypto";
import { SessionService } from "../services/session.service";
import { query } from "../config/db";
import { prisma } from "../config/prisma";
import { AuthenticatedUser } from "../types";

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string, detail?: any) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${msg}`);
    passed++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${msg}`, detail !== undefined ? detail : "");
    failed++;
  }
}

async function runDistributedSecurityAudit() {
  console.log("\n=======================================================");
  console.log("  DISTRIBUTED REFRESH TOKEN ROTATION SECURITY AUDIT");
  console.log("=======================================================\n");

  const testUser = await prisma.public_users.findFirst({
    where: { email: "day2_admin@prefix4mock.com" },
    select: { id: true, email: true, account_status: true },
  });

  if (!testUser) {
    throw new Error("Test user day2_admin@prefix4mock.com missing in DB");
  }

  const authUser: AuthenticatedUser = {
    id: testUser.id,
    email: testUser.email,
    role: "admin",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  // ─────────────────────────────────────────────────────────────
  // 1. Same-Process Concurrent Refresh
  // ─────────────────────────────────────────────────────────────
  console.log("--- 1. Same-Process Concurrent Refresh ---");
  const session1 = await SessionService.createSession(authUser);
  const R1 = session1.refreshToken;

  // Fire two concurrent rotation calls presenting R1
  const [rotA, rotB] = await Promise.all([
    SessionService.rotateRefreshToken(R1),
    SessionService.rotateRefreshToken(R1),
  ]);

  assert(rotA.success && rotB.success, "1. Both concurrent requests succeeded");
  assert(rotA.refreshToken === rotB.refreshToken, "1. Both requests received the exact same canonical refresh token");
  assert(rotA.accessToken !== undefined && rotB.accessToken !== undefined, "1. Both received valid access tokens");

  // Verify DB state matches the single issued canonical token
  const dbCheck1 = await prisma.user_sessions.findUnique({
    where: { id: session1.sessionId },
    select: { refresh_token_hash: true, rotated_from_hash: true, is_revoked: true },
  });
  assert(
    dbCheck1?.refresh_token_hash === SessionService.hashRefreshToken(rotA.refreshToken!),
    "1. PostgreSQL refresh_token_hash matches the single canonical token"
  );
  assert(dbCheck1?.is_revoked === false, "1. Session is NOT revoked");

  // ─────────────────────────────────────────────────────────────
  // 2. Concurrent Refresh Across Independent Backend Processes
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 2. Independent Backend Processes (Zero Shared Memory) ---");
  // Process 1 rotates R_init -> R_canonical and caches locally
  const session2 = await SessionService.createSession(authUser);
  const R_init = session2.refreshToken;
  const proc1Rotation = await SessionService.rotateRefreshToken(R_init);
  assert(proc1Rotation.success, "2. Process 1 rotated R_init successfully");
  const R_canonical = proc1Rotation.refreshToken!;

  // Simulate Process 2: Completely isolated memory space (clear in-memory caches and in-flight maps)
  (SessionService as any).recentRotationCache.clear();
  (SessionService as any).inFlightRefreshes.clear();

  // Process 2 receives R_init within the 20s grace window
  const proc2Rotation = await SessionService.rotateRefreshToken(R_init);
  assert(proc2Rotation.success, "2. Process 2 safely handled R_init without shared memory");
  assert(
    proc2Rotation.refreshToken === undefined,
    "2. Zero-disclosure: Process 2 receives refreshToken: undefined (does NOT disclose R_canonical to old token presenter)"
  );
  assert(proc2Rotation.accessToken !== undefined, "2. Process 2 issued valid access token");

  // Verify PostgreSQL hash was NOT corrupted or overwritten
  const dbCheck2 = await prisma.user_sessions.findUnique({
    where: { id: session2.sessionId },
    select: { refresh_token_hash: true, rotated_from_hash: true, is_revoked: true },
  });
  assert(
    dbCheck2?.refresh_token_hash === SessionService.hashRefreshToken(R_canonical),
    "2. Database refresh_token_hash remains strictly bound to R_canonical"
  );
  assert(dbCheck2?.is_revoked === false, "2. Session family was NOT falsely revoked");

  // ─────────────────────────────────────────────────────────────
  // 3. Refresh After Backend Restart Within Grace Window
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 3. Backend Restart Within Grace Window ---");
  // Wipe all in-memory state to simulate cold process restart
  (SessionService as any).recentRotationCache.clear();
  (SessionService as any).inFlightRefreshes.clear();

  const postRestartGrace = await SessionService.rotateRefreshToken(R_init);
  assert(postRestartGrace.success, "3. Cold-restarted server succeeds within grace window");
  assert(
    postRestartGrace.refreshToken === undefined,
    "3. Zero-disclosure: Cold-restarted server issues access token with refreshToken: undefined"
  );
  assert(postRestartGrace.accessToken !== undefined, "3. Cold-restarted server issued valid access token");

  // ─────────────────────────────────────────────────────────────
  // 4. Refresh After Backend Restart Outside Grace Window
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 4. Backend Restart Outside Grace Window (Stolen Token Detection) ---");
  // Wipe memory and age rotation timestamp to 75 seconds ago
  (SessionService as any).recentRotationCache.clear();
  (SessionService as any).inFlightRefreshes.clear();

  await query(
    `UPDATE public.user_sessions SET last_rotated_at = NOW() - INTERVAL '75 seconds' WHERE id = $1`,
    [session2.sessionId]
  );

  // Attacker attempts to replay R_init outside grace window
  const postRestartExpired = await SessionService.rotateRefreshToken(R_init);
  assert(postRestartExpired.success === false, "4. Replay outside grace window is strictly rejected");
  assert(
    postRestartExpired.error === "token_reuse_detected",
    "4. Error code is strictly 'token_reuse_detected'"
  );

  // Verify entire family is revoked in PostgreSQL
  const dbCheck4 = await prisma.user_sessions.findUnique({
    where: { id: session2.sessionId },
    select: { is_revoked: true, revocation_reason: true },
  });
  assert(dbCheck4?.is_revoked === true, "4. Entire session family revoked in DB");
  assert(dbCheck4?.revocation_reason === "reuse_detected", "4. Revocation reason recorded as 'reuse_detected'");

  // ─────────────────────────────────────────────────────────────
  // 5. Legitimate Delayed Tab Requests
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 5. Legitimate Delayed Tab Requests ---");
  const session5 = await SessionService.createSession(authUser);
  const R5_old = session5.refreshToken;
  const rotTab1 = await SessionService.rotateRefreshToken(R5_old);
  assert(rotTab1.success, "5. Tab 1 rotated token successfully");

  // Tab 2 was throttled/delayed in background for 15 seconds
  await query(
    `UPDATE public.user_sessions SET last_rotated_at = NOW() - INTERVAL '15 seconds' WHERE id = $1`,
    [session5.sessionId]
  );
  // Clear memory to simulate distributed node handling Tab 2
  (SessionService as any).recentRotationCache.clear();

  const rotTab2 = await SessionService.rotateRefreshToken(R5_old);
  assert(rotTab2.success, "5. Delayed Tab 2 succeeds via distributed grace recovery");
  assert(
    rotTab2.refreshToken === undefined,
    "5. Delayed Tab 2 receives refreshToken: undefined under Zero-Disclosure"
  );
  assert(rotTab2.accessToken !== undefined, "5. Delayed Tab 2 receives valid access token");

  // ─────────────────────────────────────────────────────────────
  // 6. Genuine Stolen-Token Replay
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 6. Genuine Stolen-Token Replay ---");
  // Attacker steals R5_old and presents it after 60s
  await query(
    `UPDATE public.user_sessions SET last_rotated_at = NOW() - INTERVAL '65 seconds' WHERE id = $1`,
    [session5.sessionId]
  );
  (SessionService as any).recentRotationCache.clear();

  const attackerReplay = await SessionService.rotateRefreshToken(R5_old);
  assert(attackerReplay.success === false, "6. Stolen token replay strictly blocked");
  assert(attackerReplay.error === "token_reuse_detected", "6. Blocked with 'token_reuse_detected'");

  // ─────────────────────────────────────────────────────────────
  // 7. Refresh-Token Reuse After Grace Period
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 7. Refresh-Token Reuse After Grace Period ---");
  // Legitimate client also blocked now because family was compromised
  const legitBlocked = await SessionService.rotateRefreshToken(rotTab1.refreshToken!);
  assert(legitBlocked.success === false, "7. Compromised token family cannot issue tokens to anyone");

  // ─────────────────────────────────────────────────────────────
  // 8. Database Transaction and Locking Correctness
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 8. Database Transaction and Locking Correctness ---");
  const session8 = await SessionService.createSession(authUser);
  const R8 = session8.refreshToken;

  // Run 5 rapid concurrent rotations in parallel
  const rapidResults = await Promise.all([
    SessionService.rotateRefreshToken(R8),
    SessionService.rotateRefreshToken(R8),
    SessionService.rotateRefreshToken(R8),
    SessionService.rotateRefreshToken(R8),
    SessionService.rotateRefreshToken(R8),
  ]);

  const allSucceeded = rapidResults.every((r) => r.success);
  const issuedTokens = rapidResults.map((r) => r.refreshToken).filter((t): t is string => !!t);
  const uniqueTokens = new Set(issuedTokens);
  assert(allSucceeded, "8. All 5 rapid concurrent rotations handled without deadlock");
  assert(uniqueTokens.size <= 1 && issuedTokens.length > 0, "8. At most 1 unique canonical refresh token issued across all 5 callers");

  // ─────────────────────────────────────────────────────────────
  // 9. No Dangling Client Cookie Can Be Issued
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 9. No Dangling Client Cookie Can Be Issued ---");
  const issuedToken = Array.from(uniqueTokens)[0]!;
  const dbSession8 = await prisma.user_sessions.findUnique({
    where: { id: session8.sessionId },
    select: { refresh_token_hash: true, session_token_hash: true },
  });
  assert(
    dbSession8?.refresh_token_hash === SessionService.hashRefreshToken(issuedToken),
    "9. Issued token strictly matches PostgreSQL active refresh_token_hash"
  );
  const decryptedToken = SessionService.decryptRefreshToken(dbSession8?.session_token_hash || "");
  assert(
    decryptedToken === issuedToken,
    "9. PostgreSQL encrypted envelope strictly reproduces issued token"
  );

  // ─────────────────────────────────────────────────────────────
  // 10. No Legitimate Refresh Causes False Revocation
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 10. No Legitimate Refresh Request Causes False Revocation ---");
  // Subsequent normal rotation from the canonical token succeeds cleanly
  const nextGenRotation = await SessionService.rotateRefreshToken(issuedToken);
  assert(nextGenRotation.success, "10. Legitimate rotation to next generation succeeds cleanly");
  assert(nextGenRotation.refreshToken !== issuedToken, "10. Advanced to new generation token");

  const dbSession8Final = await prisma.user_sessions.findUnique({
    where: { id: session8.sessionId },
    select: { is_revoked: true, refresh_token_hash: true, rotated_from_hash: true },
  });
  assert(dbSession8Final?.is_revoked === false, "10. Session family is active and healthy");
  assert(
    dbSession8Final?.rotated_from_hash === SessionService.hashRefreshToken(issuedToken),
    "10. Previous token tracked in rotated_from_hash"
  );

  console.log("\n=======================================================");
  console.log(`  SECURITY AUDIT RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runDistributedSecurityAudit()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Distributed security audit error:", err);
    process.exit(1);
  });

