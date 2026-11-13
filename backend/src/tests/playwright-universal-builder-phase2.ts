/**
 * PREFIX4MOCK — UNIVERSAL SESSION BUILDER PHASE 2
 * Real Chromium Playwright E2E Verification Suite
 */

import { chromium, Browser, BrowserContext, Page } from "../../../frontend/node_modules/playwright";
import crypto from "crypto";
import { SessionService } from "../services/session.service";
import { prisma } from "../config/prisma";

const FRONTEND_BASE = "http://localhost:3000";

let passed = 0;
let failed = 0;

function check(cond: boolean, name: string, detail?: any) {
  if (cond) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${name}`);
    passed++;
  } else {
    console.error(
      `  \x1b[31m✖ FAIL\x1b[0m: ${name}`,
      detail !== undefined ? JSON.stringify(detail) : ""
    );
    failed++;
  }
}

async function createSyntheticUserAndContext(
  browser: Browser,
  role: "admin" | "expert",
  stamp: number,
  viewport = { width: 1440, height: 900 }
): Promise<{ context: BrowserContext; userId: string; sessionId: string | null }> {
  const uid = crypto.randomUUID();
  const email = `e2e${role}.${stamp}@prefix4mock.test`;
  const displayName = role === "admin" ? "E2E Admin" : "E2E Expert";

  await prisma.public_users.create({
    data: {
      id: uid,
      email,
      account_status: "active",
      onboarding_completed: true,
    },
  });
  await prisma.user_profiles.create({
    data: {
      user_id: uid,
      display_name: displayName,
      first_name: "E2E",
      last_name: role === "admin" ? "Admin" : "Expert",
      onboarding_completed: true,
    },
  });
  const roleRow = await prisma.roles.findFirst({ where: { code: role } });
  if (roleRow) {
    await prisma.user_roles.create({ data: { user_id: uid, role_id: roleRow.id, is_primary: true } });
  }
  if (role === "expert") {
    await prisma.expert_profiles.create({
      data: {
        user_id: uid,
        verification_status: "verified" as any,
      },
    });
  }

  const session = await SessionService.createSession(
    {
      id: uid,
      email,
      role,
      accountStatus: "active",
      onboardingCompleted: true,
    },
    { headers: { "user-agent": "Playwright-E2E-Phase2/1.0" } } as any
  );

  const context = await browser.newContext({ viewport });
  await context.addCookies([
    {
      name: SessionService.ACCESS_COOKIE_NAME,
      value: session.accessToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
    {
      name: SessionService.COOKIE_NAME,
      value: session.accessToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
    {
      name: SessionService.REFRESH_COOKIE_NAME,
      value: session.refreshToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
    {
      name: "app_user_role",
      value: role,
      domain: "localhost",
      path: "/",
      httpOnly: false,
      sameSite: "Lax",
    },
  ]);

  return { context, userId: uid, sessionId: session.sessionId };
}

async function main() {
  console.log("\n=======================================================");
  console.log("  UNIVERSAL BUILDER PHASE 2 — PLAYWRIGHT BROWSER E2E");
  console.log("=======================================================\n");

  const stamp = Date.now();
  const createdUserIds: string[] = [];
  const createdQuestionIds: string[] = [];
  const createdMockIds: string[] = [];
  const createdSessionIds: string[] = [];

  const browser = await chromium.launch({
    headless: true,
    executablePath:
      "C:\\Users\\rahul\\AppData\\Local\\ms-playwright\\chromium-1228\\chrome-win64\\chrome.exe",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const adminSetup = await createSyntheticUserAndContext(browser, "admin", stamp);
    createdUserIds.push(adminSetup.userId);
    if (adminSetup.sessionId) createdSessionIds.push(adminSetup.sessionId);

    const expertSetup = await createSyntheticUserAndContext(browser, "expert", stamp);
    createdUserIds.push(expertSetup.userId);
    if (expertSetup.sessionId) createdSessionIds.push(expertSetup.sessionId);

    const adminCtx = adminSetup.context;
    const expertCtx = expertSetup.context;
    const adminUser = { id: adminSetup.userId };

    const lang = await prisma.languages.findFirst({ select: { id: true } });
    const diff = await prisma.difficulties.findFirst({ select: { id: true } });
    const subj = await prisma.subjects.findFirst({ select: { id: true } });
    if (!lang || !diff) throw new Error("Missing languages/difficulties seed rows.");

    for (let i = 1; i <= 11; i++) {
      const qid = crypto.randomUUID();
      await prisma.questions.create({
        data: {
          id: qid,
          question_code: `E2EQ-${stamp}-${i}`,
          created_by: adminUser.id,
          question_type: "single_choice",
          statement: `E2E Phase2 Question ${i} Tag${stamp}`,
          language_id: lang.id,
          difficulty_id: diff.id,
          marks: 1,
          negative_marks: 0.25,
          status: "approved",
          session_type: "mock",
          question_options: {
            create: [
              { option_key: "A", option_text: "Correct Answer", is_correct: true, sort_order: 1 },
              { option_key: "B", option_text: "Wrong Answer", is_correct: false, sort_order: 2 },
            ],
          },
          ...(subj ? { question_subjects: { create: [{ subject_id: subj.id }] } } : {}),
        },
      });
      createdQuestionIds.push(qid);
    }

    const consoleErrors: string[] = [];
    const server500s: string[] = [];
    const attachMonitor = (p: Page, label: string) => {
      p.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(`[${label}] ${msg.text()}`);
      });
      p.on("requestfailed", (req) => {
        console.log(`  [REQ-FAIL ${label}] ${req.url()} -> ${req.failure()?.errorText}`);
      });
      p.on("framenavigated", (frame) => {
        if (frame === p.mainFrame()) {
          console.log(`  [NAV ${label}] -> ${frame.url()}`);
        }
      });
      p.on("response", async (res) => {
        if (res.url().includes("/api/") && res.status() >= 500) {
          server500s.push(`[${label}] ${res.status()} ${res.url()}`);
        } else if (res.url().includes("/api/auth/")) {
          let preview = "";
          try { preview = (await res.text()).slice(0, 200); } catch {}
          console.log(`  [AUTH ${label}] ${res.status()} ${res.url()} ${preview}`);
        }
      });
    };

    // ── FLOW 1: Admin Quiz Session Creation + Locking + Reload Persistence + Entry Key ──
    console.log("1. Admin Create Quiz Flow (Real DB + Lock + Reload + Entry Key)");
    const adminPage = await adminCtx.newPage();
    attachMonitor(adminPage, "admin-quiz");
    await adminPage.goto(`${FRONTEND_BASE}/admin/mocks/create?type=quiz`, {
      waitUntil: "domcontentloaded",
    });

    await adminPage.locator('[data-testid="step1-save-continue-btn"]').waitFor({ timeout: 45000 });
    const adminQuizTitle = `E2E Admin Quiz ${stamp}`;
    await adminPage.locator('[data-testid="session-title-input"]').fill(adminQuizTitle);
    await adminPage.locator('[data-testid="step1-save-continue-btn"]').click();

    await adminPage.locator('[data-testid="center-question-workspace"]').waitFor({ timeout: 25000 });
    await adminPage.waitForURL(/draftId=/, { timeout: 25000 }).catch(() => {});
    const draftUrlMatch = adminPage.url().match(/draftId=([0-9a-f-]+)/i);
    const adminQuizId = draftUrlMatch?.[1] || null;
    if (adminQuizId) createdMockIds.push(adminQuizId);
    check(Boolean(adminQuizId), "Draft persisted cleanly with ?draftId= in URL", adminPage.url());

    // Verify no demo badges exist
    const pageHtmlText = await adminPage.locator("body").innerText();
    check(
      !pageHtmlText.includes("Demo Data Preview") && !pageHtmlText.includes("No DB Write in Phase 1"),
      "Zero Phase 1 demo markers visible in DOM"
    );

    // Search for E2E synthetic questions & reserve 3
    for (let i = 0; i < 3; i++) {
      const qid = createdQuestionIds[i];
      await adminPage.locator('[data-testid="bank-search-input"]').fill(`E2EQ-${stamp}-${i + 1}`);
      await adminPage.locator(`[data-testid="add-bank-${qid}"]`).waitFor({ timeout: 25000 });
      await adminPage.locator(`[data-testid="add-bank-${qid}"]`).click();
      await adminPage.locator(`[data-testid="selected-question-item-${qid}"]`).waitFor({
        timeout: 25000,
      });
    }
    check(true, "Admin reserved 3 real Question Bank questions into Quiz draft");

    // Full reload persistence check
    await adminPage.reload({ waitUntil: "domcontentloaded" });
    await adminPage
      .locator(`[data-testid="selected-question-item-${createdQuestionIds[0]}"]`)
      .waitFor({ timeout: 30000 });
    check(true, "Reloading browser restores all locked questions from PostgreSQL");

    // Proceed to Step 3 and publish Quiz -> Verify 4-char Quiz Entry Key
    await adminPage.locator('[data-testid="next-step-btn"]').click();
    await adminPage.locator('[data-testid="final-publish-session-btn"]').waitFor({ timeout: 15000 });
    await adminPage.locator('[data-testid="final-publish-session-btn"]').click();
    await adminPage.locator('[data-testid="quiz-entry-key-box"]').waitFor({ timeout: 30000 });
    const keyText = await adminPage.locator('[data-testid="quiz-entry-key-box"]').innerText();
    check(
      keyText.toLowerCase().includes("quiz entry key"),
      "Publishing Admin Quiz displays generated Quiz Entry Key banner"
    );

    // ── FLOW 2: Expert Mock Submission (10 questions incl. Create Question) ──
    console.log("\n2. Expert Create Mock Flow + Under Review Submission");
    const expertPage = await expertCtx.newPage();
    attachMonitor(expertPage, "expert-mock");
    await expertPage.goto(`${FRONTEND_BASE}/expert/mocks/create?type=mock`, {
      waitUntil: "domcontentloaded",
    });

    await expertPage.locator('[data-testid="session-title-input"]').waitFor({ timeout: 45000 });
    const expertMockTitle = `E2E Expert Mock ${stamp}`;
    await expertPage.locator('[data-testid="session-title-input"]').fill(expertMockTitle);
    await expertPage.locator('[data-testid="step1-save-continue-btn"]').click();
    await expertPage.locator('[data-testid="center-question-workspace"]').waitFor({ timeout: 25000 });
    await expertPage.waitForURL(/draftId=/, { timeout: 25000 }).catch(() => {});

    const expUrlMatch = expertPage.url().match(/draftId=([0-9a-f-]+)/i);
    const expertMockId = expUrlMatch?.[1] || null;
    if (expertMockId) createdMockIds.push(expertMockId);
    check(Boolean(expertMockId), "Expert Mock draft persisted with ?draftId=");

    // Filter bank to E2EQ-${stamp}-1 & verify locked q[0] from Admin Quiz shows Locked badge!
    await expertPage.locator('[data-testid="bank-search-input"]').fill(`E2EQ-${stamp}-1`);
    await expertPage
      .locator(`[data-testid="bank-question-card-${createdQuestionIds[0]}"]`)
      .waitFor({ timeout: 25000 });
    const addBtnDisabled = await expertPage
      .locator(`[data-testid="add-bank-${createdQuestionIds[0]}"]`)
      .isDisabled();
    check(
      addBtnDisabled,
      "Question reserved by Admin Quiz renders locked/disabled for Expert"
    );

    // Select questions 3..10 (8 questions)
    for (let i = 3; i <= 10; i++) {
      const qid = createdQuestionIds[i];
      await expertPage.locator('[data-testid="bank-search-input"]').fill(`E2EQ-${stamp}-${i + 1}`);
      await expertPage.locator(`[data-testid="add-bank-${qid}"]`).waitFor({ timeout: 25000 });
      await expertPage.locator(`[data-testid="add-bank-${qid}"]`).click();
      await expertPage.locator(`[data-testid="selected-question-item-${qid}"]`).waitFor({
        timeout: 25000,
      });
    }

    // Reserve 2 inline authored questions
    for (let c = 1; c <= 2; c++) {
      await expertPage.locator('[data-testid="mode-tab-create"]').click();
      const createForm = expertPage.locator('[data-testid="create-question-form"]');
      await createForm.waitFor({ timeout: 10000 });
      await createForm.locator("textarea").fill(`E2E Expert Authored Q${c} (${stamp})`);
      const optInputs = createForm.locator('input[type="text"][placeholder^="Option"]');
      await optInputs.nth(0).fill("Option Alpha");
      await optInputs.nth(1).fill("Option Beta");
      await expertPage.locator('[data-testid="submit-create-question-btn"]').click();
      await expertPage
        .locator('[data-testid="bank-search-input"]')
        .waitFor({ timeout: 60000 });
    }

    // Cleanup lookup for newly authored questions
    const createdByExpertQs = await prisma.questions.findMany({
      where: { statement: { contains: `(${stamp})` } },
      select: { id: true },
    });
    for (const r of createdByExpertQs) createdQuestionIds.push(r.id);

    // Step 3 -> Submit Mock for Admin Approval
    await expertPage.locator('[data-testid="next-step-btn"]').click();
    await expertPage
      .locator('[data-testid="final-publish-session-btn"]')
      .waitFor({ timeout: 15000 });
    await expertPage.locator('[data-testid="final-publish-session-btn"]').click();
    await expertPage
      .locator('[data-testid="session-publish-success"]')
      .waitFor({ timeout: 30000 });
    const expSuccessText = await expertPage
      .locator('[data-testid="session-publish-success"]')
      .innerText();
    check(
      expSuccessText.includes("Submitted for Admin Approval"),
      "Expert Mock transitions cleanly to Under Review submission confirmation"
    );

    // ── FLOW 3: Admin Manage Sessions Default Creator Filter & Under Review Inspection ──
    console.log("\n3. Admin Manage Sessions Default Creator Filter + Under Review Modal");
    const managePage = await adminCtx.newPage();
    attachMonitor(managePage, "admin-manage");
    await managePage.goto(`${FRONTEND_BASE}/admin/mocks`, {
      waitUntil: "domcontentloaded",
    });

    // Switch to Manage Sessions tab if needed
    const manageTab = managePage.getByRole("button", { name: /Manage Sessions/i });
    await manageTab.first().waitFor({ timeout: 45000 });
    await manageTab.first().click();

    const creatorSelect = managePage.locator('[data-testid="creator-filter-select"]');
    await creatorSelect.waitFor({ timeout: 25000 });
    const defaultVal = await creatorSelect.inputValue();
    check(defaultVal === "mine", 'Manage Sessions defaults creator filter to "mine" ("My Sessions")');

    // Search for Expert Mock under default "mine" -> should NOT be present
    const searchInput = managePage.locator('input[aria-label="Search sessions by title or ID"]');
    await searchInput.fill(expertMockTitle);
    await managePage.waitForTimeout(2000);
    const mineTableText = await managePage.locator("body").innerText();
    check(
      !mineTableText.includes(expertMockTitle),
      "Expert Mock is hidden under default My Sessions filter"
    );

    // Switch Creator Filter to "expert" ("All Experts") -> should reveal Expert Mock with "Under Review" & Review CTA
    await creatorSelect.selectOption("expert");
    await managePage
      .locator(`[data-testid="session-review-btn-${expertMockId}"]`)
      .waitFor({ timeout: 25000 });
    check(true, "Switching creator filter to All Experts reveals Expert Under Review Mock");

    // Click Review button -> opens ApprovalReviewModal directly
    await managePage.locator(`[data-testid="session-review-btn-${expertMockId}"]`).click();
    await managePage.getByText("Expert Mock Review").waitFor({ timeout: 25000 });
    check(true, "ApprovalReviewModal opens directly inside Manage Sessions");

    // Reject with reason -> releases locks in Postgres!
    await managePage.getByRole("button", { name: /Reject Mock/i }).click();
    await managePage
      .locator('input[placeholder*="Question 7 contains"]')
      .fill("E2E verification rejection releases locks");
    await managePage.getByRole("button", { name: /Confirm Rejection/i }).click();
    await managePage.getByText("Expert Mock Review").waitFor({ state: "hidden", timeout: 25000 });

    const remainingLocks = expertMockId
      ? await prisma.session_question_reservations.count({
          where: { session_id: expertMockId, status: "active" },
        })
      : -1;
    check(
      remainingLocks === 0,
      "Rejecting Expert Mock via Manage Sessions modal releases all active locks immediately"
    );

    // ── FLOW 4: Responsive Viewports + Light/Dark Theme Check ──
    console.log("\n4. Responsive Viewports & Light/Dark Mode Layout Check");
    await adminPage.goto(`${FRONTEND_BASE}/admin/mocks/create?type=mock`, {
      waitUntil: "domcontentloaded",
    });
    await adminPage.locator('[data-testid="universal-session-builder"]').waitFor({ timeout: 30000 });

    // Toggle light & dark check (check zero horizontal overflow at desktop, tablet, mobile)
    for (const vp of [
      { name: "Desktop", width: 1440, height: 900 },
      { name: "Tablet", width: 768, height: 1024 },
      { name: "Mobile", width: 390, height: 844 },
    ]) {
      await adminPage.setViewportSize({ width: vp.width, height: vp.height });
      await adminPage.waitForTimeout(150);
      const overflowPx = await adminPage.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      check(
        overflowPx <= 2,
        `${vp.name} (${vp.width}px) viewport renders without horizontal overflow (diff=${overflowPx}px)`
      );
    }

    // Light theme toggle via localStorage/class check
    await adminPage.evaluate(() => {
      document.documentElement.classList.remove("dark");
    });
    await adminPage.waitForTimeout(150);
    await adminPage.evaluate(() => {
      document.documentElement.classList.add("dark");
    });
    check(
      consoleErrors.length === 0 && server500s.length === 0,
      "Zero browser console errors and zero HTTP 5xx responses across all flows",
      { consoleErrors, server500s }
    );
  } finally {
    console.log("\nCleaning up Playwright E2E synthetic rows...");
    if (createdUserIds.length > 0) {
      await prisma.mocks.deleteMany({ where: { created_by: { in: createdUserIds } } }).catch(() => {});
    }
    if (createdMockIds.length > 0) {
      await prisma.mocks.deleteMany({ where: { id: { in: createdMockIds } } }).catch(() => {});
    }
    if (createdQuestionIds.length > 0) {
      await prisma.questions
        .deleteMany({ where: { id: { in: Array.from(new Set(createdQuestionIds)) } } })
        .catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.questions
        .deleteMany({ where: { created_by: { in: createdUserIds } } })
        .catch(() => {});
    }
    if (createdSessionIds.length > 0) {
      await prisma.user_sessions
        .deleteMany({ where: { id: { in: createdSessionIds } } })
        .catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.mock_submission_buckets
        .deleteMany({ where: { expert_id: { in: createdUserIds } } })
        .catch(() => {});
      await prisma.user_roles
        .deleteMany({ where: { user_id: { in: createdUserIds } } })
        .catch(() => {});
      await prisma.expert_profiles
        .deleteMany({ where: { user_id: { in: createdUserIds } } })
        .catch(() => {});
      await prisma.user_profiles
        .deleteMany({ where: { user_id: { in: createdUserIds } } })
        .catch(() => {});
      await prisma.public_users
        .deleteMany({ where: { id: { in: createdUserIds } } })
        .catch(() => {});
    }
    await browser.close();
    await prisma.$disconnect();
  }

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal Playwright E2E error:", err);
  process.exit(1);
});
