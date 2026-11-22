// backend/src/tests/reservation-worker-removal.test.ts
import assert from "assert";
import fs from "fs";
import path from "path";
import { ReservationService } from "../services/reservation.service";
import { CronController } from "../controllers/cron.controller";

console.log("================================================================================");
console.log("PHASE 2 AUDIT: RESERVATIONSERVICE BACKGROUND WORKER REMOVAL VERIFICATION");
console.log("================================================================================");

let passed = 0;
let failed = 0;

function it(desc: string, fn: () => void | Promise<void>) {
  try {
    const res = fn();
    if (res instanceof Promise) {
      return res
        .then(() => {
          passed++;
          console.log(`  [PASS] ${desc}`);
        })
        .catch((err) => {
          failed++;
          console.error(`  [FAIL] ${desc}:`, err.message || err);
        });
    }
    passed++;
    console.log(`  [PASS] ${desc}`);
  } catch (err: any) {
    failed++;
    console.error(`  [FAIL] ${desc}:`, err.message || err);
  }
}

async function runTests() {
  console.log("\n--- Suite 1: Server Startup Audit (Static Verification) ---");

  const serverTsPath = path.resolve(__dirname, "../server.ts");
  const serverTs = fs.readFileSync(serverTsPath, "utf8");

  it("server.ts does NOT import ReservationService", () => {
    assert(
      !serverTs.includes('from "./services/reservation.service"'),
      "server.ts should not import ReservationService"
    );
  });

  it("server.ts does NOT call ReservationService.startCleanupWorker", () => {
    assert(
      !serverTs.includes("ReservationService.startCleanupWorker"),
      "server.ts must not call startCleanupWorker"
    );
  });

  it("server.ts does NOT call ReservationService.stopCleanupWorker in shutdown hooks", () => {
    assert(
      !serverTs.includes("ReservationService.stopCleanupWorker"),
      "server.ts must not call stopCleanupWorker in shutdown hooks"
    );
  });

  it("server.ts shutdown hooks cleanly close db pool without worker references", () => {
    assert(serverTs.includes("closeDbPool()"), "server.ts must preserve closeDbPool");
  });

  console.log("\n--- Suite 2: ReservationService Worker Retirement & No-Op Behavior ---");

  it("ReservationService.isWorkerRunning() returns false", () => {
    assert.strictEqual(ReservationService.isWorkerRunning(), false);
  });

  it("ReservationService.startCleanupWorker() does NOT schedule active timers", () => {
    // Calling startCleanupWorker should log deprecation and be a safe no-op
    ReservationService.startCleanupWorker(1000);
    assert.strictEqual(ReservationService.isWorkerRunning(), false);
  });

  it("ReservationService.stopCleanupWorker() is safe no-op", () => {
    ReservationService.stopCleanupWorker();
    assert.strictEqual(ReservationService.isWorkerRunning(), false);
  });

  console.log("\n--- Suite 3: ReservationService Core & API Integrity ---");

  it("ReservationService.cleanupExpiredSoftReservations remains available for on-demand execution", () => {
    assert(
      typeof ReservationService.cleanupExpiredSoftReservations === "function",
      "cleanupExpiredSoftReservations must be preserved"
    );
  });

  it("ReservationService.reserveQuestionsForSession remains available", () => {
    assert(
      typeof ReservationService.reserveQuestionsForSession === "function",
      "reserveQuestionsForSession must be preserved"
    );
  });

  it("ReservationService.releaseAllForSessionTx remains available", () => {
    assert(
      typeof ReservationService.releaseAllForSessionTx === "function",
      "releaseAllForSessionTx must be preserved"
    );
  });

  it("ReservationService.renewSessionReservationLease remains available", () => {
    assert(
      typeof ReservationService.renewSessionReservationLease === "function",
      "renewSessionReservationLease must be preserved"
    );
  });

  it("ReservationService.checkSchemaCompatibility remains available", () => {
    assert(
      typeof ReservationService.checkSchemaCompatibility === "function",
      "checkSchemaCompatibility must be preserved"
    );
  });

  it("ReservationService.syncSessionQuestionsTx remains available", () => {
    assert(
      typeof ReservationService.syncSessionQuestionsTx === "function",
      "syncSessionQuestionsTx must be preserved"
    );
  });

  it("CronController.cleanupReservations endpoint handler remains available", () => {
    assert(
      typeof CronController.cleanupReservations === "function",
      "CronController.cleanupReservations must be preserved for external cron execution"
    );
  });

  console.log("\n================================================================================");
  console.log(`TOTAL RESULT: ${passed} PASSED | ${failed} FAILED`);
  console.log("================================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
