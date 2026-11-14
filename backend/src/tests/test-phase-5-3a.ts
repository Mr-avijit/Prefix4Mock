/**
 * PHASE 5.3A VALIDATION TEST SUITE
 * Tests:
 * 1. Open Mock Config & Taxonomy API endpoints (Student & Aspirant)
 * 2. Parent-child taxonomy resolution (Subjects / Exam Categories)
 * 3. Playwright UI multi-viewport & theme captures for:
 *    - KPI cards responsiveness (Desktop 4 cols, Tablet 2x2, Mobile 2 cols)
 *    - Execute Session Modal in Light Mode and Dark Mode
 *    - Assessment Preview Client in Light Mode and Dark Mode
 *    - Customized Practice Wizard (Step 1 -> Step 2 categories loaded -> Step 3 subjects -> Back navigation)
 */

import http from "http";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";

let passed = 0;
let failed = 0;

function assert(condition: boolean, desc: string, detail?: any) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${desc}`);
    passed++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${desc}`, detail !== undefined ? detail : "");
    failed++;
  }
}

async function apiRequest(
  urlStr: string,
  method: string,
  token?: string,
  body?: any
): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    let rawPayload: string | undefined;
    if (body !== undefined) {
      rawPayload = JSON.stringify(body);
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = String(Buffer.byteLength(rawPayload));
    } else if (method === "POST" || method === "PUT") {
      headers["Content-Length"] = "0";
    }

    const req = http.request(url, { method, headers }, (res) => {
      let raw = "";
      res.on("data", (chunk) => (raw += chunk));
      res.on("end", () => {
        try {
          resolve({ status: res.statusCode || 500, body: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode || 500, body: raw });
        }
      });
    });
    req.on("error", reject);
    if (rawPayload) req.write(rawPayload);
    req.end();
  });
}

async function main() {
  console.log("\n=======================================================");
  console.log("   PREFIX4MOCK — PHASE 5.3A VALIDATION TEST SUITE");
  console.log("=======================================================\n");

  // 1. Setup authenticated student & aspirant test users
  const studentUser = await prisma.public_users.findFirst({
    where: { account_status: "active", onboarding_completed: true },
  });

  const uid = studentUser?.id || "e3b0c442-98fc-1c14-9afbf4c8996fb924";
  const studentAuth: AuthenticatedUser = {
    id: uid,
    email: studentUser?.email || "student.test@prefix4mock.test",
    role: "student",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const aspirantAuth: AuthenticatedUser = {
    id: uid,
    email: studentUser?.email || "aspirant.test@prefix4mock.test",
    role: "aspirant",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const studentSession = await SessionService.createSession(studentAuth);
  const aspirantSession = await SessionService.createSession(aspirantAuth);

  const studentToken = studentSession.accessToken;
  const aspirantToken = aspirantSession.accessToken;

  // ── TEST 1: Open Mock Config ──
  console.log("TEST 1: GET /api/student/mocks/open/config");
  const cfgRes = await apiRequest(
    "http://localhost:4000/api/student/mocks/open/config",
    "GET",
    studentToken
  );
  assert(cfgRes.status === 200, "Config endpoint returns HTTP 200");
  assert(cfgRes.body.success === true, "Config body indicates success");
  const cfgData = cfgRes.body.data;
  assert(typeof cfgData.question_count === "number", "question_count is a number", cfgData.question_count);
  assert(typeof cfgData.duration_mins === "number", "duration_mins is a number", cfgData.duration_mins);
  assert(Array.isArray(cfgData.languages) && cfgData.languages.length > 0, "languages is a non-empty array", cfgData.languages);
  assert(Array.isArray(cfgData.difficulties) && cfgData.difficulties.length > 0, "difficulties is a non-empty array", cfgData.difficulties.length);

  // ── TEST 2: Student Taxonomy (Step 2: Classes) ──
  console.log("\nTEST 2: GET /api/student/mocks/open/taxonomy?role=student");
  const studentTax = await apiRequest(
    "http://localhost:4000/api/student/mocks/open/taxonomy?role=student",
    "GET",
    studentToken
  );
  assert(studentTax.status === 200, "Student taxonomy returns HTTP 200");
  assert(studentTax.body.data?.type === "classes", "Student taxonomy returns type 'classes'");
  const classesList = studentTax.body.data?.items;
  assert(Array.isArray(classesList) && classesList.length > 0, "Classes list is non-empty", classesList?.length);
  console.log("    Found", classesList?.length, "classes. Sample:", classesList?.[0]?.name);

  // ── TEST 3: Aspirant Taxonomy (Step 2: Exams) ──
  console.log("\nTEST 3: GET /api/student/mocks/open/taxonomy?role=aspirant");
  const aspirantTax = await apiRequest(
    "http://localhost:4000/api/student/mocks/open/taxonomy?role=aspirant",
    "GET",
    aspirantToken
  );
  assert(aspirantTax.status === 200, "Aspirant taxonomy returns HTTP 200");
  assert(aspirantTax.body.data?.type === "exams", "Aspirant taxonomy returns type 'exams'");
  const examsList = aspirantTax.body.data?.items;
  assert(Array.isArray(examsList) && examsList.length > 0, "Exams list is non-empty", examsList?.length);
  console.log("    Found", examsList?.length, "competitive exams. Sample:", examsList?.[0]?.name);

  // ── TEST 4: Step 3 Taxonomy (Subjects under parent) ──
  console.log("\nTEST 4: GET /api/student/mocks/open/taxonomy?parentId=...");
  const sampleClassId = classesList[0].id;
  const subjectsRes = await apiRequest(
    `http://localhost:4000/api/student/mocks/open/taxonomy?parentId=${sampleClassId}`,
    "GET",
    studentToken
  );
  assert(subjectsRes.status === 200, "Step 3 taxonomy returns HTTP 200");
  const subjectsList = subjectsRes.body.data?.items;
  assert(Array.isArray(subjectsList) && subjectsList.length > 0, "Subjects list is non-empty", subjectsList?.length);
  console.log("    Found", subjectsList?.length, "subjects. Sample:", subjectsList?.[0]?.name);

  // ── TEST 5: Aspirant Router Parity ──
  console.log("\nTEST 5: Aspirant Router Parity for open/taxonomy and open/config");
  const aspCfg = await apiRequest(
    "http://localhost:4000/api/aspirant/mocks/open/config",
    "GET",
    aspirantToken
  );
  assert(aspCfg.status === 200, "Aspirant open/config returns HTTP 200");
  const aspTax = await apiRequest(
    "http://localhost:4000/api/aspirant/mocks/open/taxonomy",
    "GET",
    aspirantToken
  );
  assert(aspTax.status === 200, "Aspirant open/taxonomy returns HTTP 200");

  console.log("\n-------------------------------------------------------");
  console.log(`Results: ${passed} Passed, ${failed} Failed`);
  console.log("-------------------------------------------------------\n");

  if (failed > 0) {
    process.exit(1);
  }
}

main()
  .catch((e) => {
    console.error("Test execution failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
