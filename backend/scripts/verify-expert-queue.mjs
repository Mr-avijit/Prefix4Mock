import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

import { SessionService } from "../src/services/session.service.js";
import { query } from "../src/config/db.js";

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log("=== RUNNING EXPERT QUESTION REVIEW QUEUE MULTI-THEME & VIEWPORT VERIFICATION ===");

  const outputDir =
    "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/screenshots";
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const adminRes = await query(
    `SELECT u.id, u.email, u.account_status, r.code as role
     FROM public.users u
     JOIN public.user_roles ur ON ur.user_id = u.id AND ur.is_primary = true
     JOIN public.roles r ON ur.role_id = r.id
     WHERE r.code = 'admin' AND u.account_status = 'active'
     LIMIT 1`
  );

  if (!adminRes.rows.length) {
    throw new Error("Admin user not found");
  }
  const admin = adminRes.rows[0];
  console.log("Admin user:", admin.email, "ID:", admin.id);

  const session = await SessionService.createSession(
    {
      id: admin.id,
      email: admin.email,
      role: "admin",
      accountStatus: admin.account_status,
      onboardingCompleted: true,
    },
    { headers: {} }
  );

  const accessToken = session.accessToken;
  const refreshToken = session.refreshToken;

  const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const port = 9229;
  const userDataDir = `/tmp/chrome-eq-verify-${Date.now()}`;
  const chromeProcess = spawn(
    chromePath,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  const runtimeErrors = [];
  const assertions = [];

  try {
    await sleep(2000);

    const listRes = await fetch(`http://127.0.0.1:${port}/json/list`);
    const listData = await listRes.json();
    const pageTarget = listData.find((t) => t.type === "page") || listData[0];

    const ws = new globalThis.WebSocket(pageTarget.webSocketDebuggerUrl);
    let idCounter = 1;
    const pending = new Map();

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.method === "Runtime.exceptionThrown") {
          runtimeErrors.push(data.params?.exceptionDetails?.text || "Runtime exception");
        }
        if (data.id && pending.has(data.id)) {
          const { resolve, reject } = pending.get(data.id);
          pending.delete(data.id);
          if (data.error) reject(new Error(JSON.stringify(data.error)));
          else resolve(data.result);
        }
      } catch (e) {
        console.error("ws parse error:", e);
      }
    };

    await new Promise((resolve) => (ws.onopen = resolve));

    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = idCounter++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    async function evalJs(expression) {
      const res = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      return res?.result?.value;
    }

    async function capture(name) {
      await sleep(500);
      const snap = await send("Page.captureScreenshot", { format: "png" });
      const filePath = path.join(outputDir, name);
      fs.writeFileSync(filePath, Buffer.from(snap.data, "base64"));
      console.log("Saved screenshot:", filePath);
    }

    async function waitForQuestionBankReady(timeout = 60000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const state = await evalJs(
          `({
            ready: Boolean(
              window.location.pathname.includes('/admin/questions') &&
              document.body.innerText.includes('Question Bank') &&
              !document.querySelector('[aria-busy="true"]') &&
              document.body.innerText.includes('Open Review Queue')
            )
          })`
        );
        if (state?.ready) {
          await sleep(600);
          return true;
        }
        await sleep(500);
      }
      throw new Error("Timed out waiting for /admin/questions");
    }

    async function waitForQueueModalReady(timeout = 25000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const state = await evalJs(
          `(() => {
            const dlg = document.querySelector('[aria-labelledby="expert-queue-modal-title"]');
            if (!dlg) return { ready: false };
            const hasCards = dlg.querySelectorAll('article').length > 0;
            const hasEmpty = dlg.innerText.includes('Review queue is clear') || dlg.innerText.includes('No questions in this view');
            const hasSkeleton = Boolean(dlg.querySelector('.animate-pulse'));
            return { ready: (hasCards || hasEmpty) && !hasSkeleton, hasCards, hasEmpty };
          })()`
        );
        if (state?.ready) {
          await sleep(450);
          return state;
        }
        await sleep(400);
      }
      throw new Error("Timed out waiting for Expert Queue modal cards");
    }

    await send("Page.enable");
    await send("DOM.enable");
    await send("Runtime.enable");
    await send("Network.enable");

    for (const cookie of [
      { name: "app_access_token", value: accessToken },
      { name: "app_session", value: accessToken },
      { name: "app_refresh_token", value: refreshToken },
    ]) {
      await send("Network.setCookie", {
        name: cookie.name,
        value: cookie.value,
        domain: "localhost",
        path: "/",
        httpOnly: true,
        secure: false,
      });
    }

    // 1. Desktop 1440x900 — Dark Mode
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    });

    await send("Page.navigate", { url: "http://localhost:3000/admin/questions" });
    try {
      await waitForQuestionBankReady(25000);
    } catch {
      await sleep(1500);
      await send("Page.navigate", { url: "http://localhost:3000/admin/questions" });
      await waitForQuestionBankReady(45000);
    }

    // Force Dark Theme
    await evalJs(`(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
      document.documentElement.style.colorScheme = 'dark';
      localStorage.setItem('theme', 'dark');
    })()`);
    await sleep(300);

    // Open Expert Review Queue modal
    await evalJs(`(() => {
      Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Open Review Queue'))?.click();
    })()`);
    await waitForQueueModalReady();

    // Check desktop dark assertions
    const darkCheck = await evalJs(`(() => {
      const dlg = document.querySelector('[aria-labelledby="expert-queue-modal-title"]');
      const brokenImgs = Array.from(dlg.querySelectorAll('img')).filter(img => img.complete && img.naturalWidth === 0).length;
      const overflow = document.documentElement.scrollWidth > window.innerWidth;
      const kpiLabels = ['Pending Review', 'All Questions', 'Needs Revision', 'Approved', 'Rejected'].every(l => dlg.innerText.includes(l));
      const hasFilters = Boolean(dlg.querySelector('select[aria-label="Filter by Subject"]')) && Boolean(dlg.querySelector('select[aria-label="Filter by Difficulty"]'));
      const hasQ1 = dlg.innerText.includes('Q1');
      return { brokenImgs, overflow, kpiLabels, hasFilters, hasQ1, cardCount: dlg.querySelectorAll('article').length };
    })()`);
    assertions.push({ name: "desktop-dark", ...darkCheck });
    await capture("eq_01_desktop_dark.png");

    // 2. Focus Mode (Desktop Dark)
    await evalJs(`(() => {
      const dlg = document.querySelector('[aria-labelledby="expert-queue-modal-title"]');
      Array.from(dlg.querySelectorAll('button')).find(b => b.textContent.trim() === 'Focus')?.click();
    })()`);
    await sleep(400);
    await capture("eq_02_focus_dark.png");

    // Switch back to List Mode
    await evalJs(`(() => {
      const dlg = document.querySelector('[aria-labelledby="expert-queue-modal-title"]');
      Array.from(dlg.querySelectorAll('button')).find(b => b.textContent.trim() === 'List')?.click();
    })()`);
    await sleep(350);

    // 3. View Context Modal (Desktop Dark)
    await evalJs(`(() => {
      const dlg = document.querySelector('[aria-labelledby="expert-queue-modal-title"]');
      Array.from(dlg.querySelectorAll('button')).find(b => b.textContent.includes('View Context'))?.click();
    })()`);
    await sleep(450);
    const contextOpen = await evalJs(`Boolean(document.querySelector('[aria-labelledby="view-context-title"]'))`);
    assertions.push({ name: "context-modal-open", open: contextOpen });
    await capture("eq_03_context_modal_dark.png");
    await evalJs(`document.querySelector('button[aria-label="Close context modal"]')?.click()`);
    await sleep(350);

    // 4. Reject Confirmation Modal (Desktop Dark)
    await evalJs(`(() => {
      const dlg = document.querySelector('[aria-labelledby="expert-queue-modal-title"]');
      Array.from(dlg.querySelectorAll('button')).find(b => b.textContent.trim() === 'Reject')?.click();
    })()`);
    await sleep(450);
    const rejectOpen = await evalJs(`Boolean(document.querySelector('[aria-labelledby="moderation-feedback-title"]'))`);
    assertions.push({ name: "reject-modal-open", open: rejectOpen });
    await capture("eq_04_reject_modal_dark.png");
    await evalJs(`document.querySelector('button[aria-label="Close moderation dialog"]')?.click()`);
    await sleep(350);

    // 5. Inspect Full Details Modal (Desktop Dark)
    await evalJs(`(() => {
      const dlg = document.querySelector('[aria-labelledby="expert-queue-modal-title"]');
      Array.from(dlg.querySelectorAll('button')).find(b => b.textContent.includes('Inspect Full Details'))?.click();
    })()`);
    await sleep(450);
    const inspectOpen = await evalJs(`Boolean(document.querySelector('[aria-labelledby="inspect-question-title"]'))`);
    assertions.push({ name: "inspect-modal-open", open: inspectOpen });
    await capture("eq_05_inspect_modal_dark.png");
    await evalJs(`document.querySelector('button[aria-label="Close question inspection modal"]')?.click()`);
    await sleep(350);

    // 6. Desktop Light Mode (1440x900)
    await evalJs(`(() => {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      document.documentElement.style.colorScheme = 'light';
      localStorage.setItem('theme', 'light');
    })()`);
    await sleep(400);
    const lightCheck = await evalJs(`(() => {
      const dlg = document.querySelector('[aria-labelledby="expert-queue-modal-title"]');
      const brokenImgs = Array.from(dlg.querySelectorAll('img')).filter(img => img.complete && img.naturalWidth === 0).length;
      const overflow = document.documentElement.scrollWidth > window.innerWidth;
      return { brokenImgs, overflow };
    })()`);
    assertions.push({ name: "desktop-light", ...lightCheck });
    await capture("eq_06_desktop_light.png");

    // 7. Tablet 768x1024 (Light)
    await send("Emulation.setDeviceMetricsOverride", {
      width: 768,
      height: 1024,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(400);
    const tabletCheck = await evalJs(`({ overflow: document.documentElement.scrollWidth > window.innerWidth })`);
    assertions.push({ name: "tablet-light", ...tabletCheck });
    await capture("eq_07_tablet_light.png");

    // 8. Mobile 390x844 (Light Mode)
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(400);
    const mobileLightCheck = await evalJs(`({ overflow: document.documentElement.scrollWidth > window.innerWidth })`);
    assertions.push({ name: "mobile-light", ...mobileLightCheck });
    await capture("eq_08_mobile_light.png");

    // 9. Mobile 390x844 (Dark Mode)
    await evalJs(`(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
      document.documentElement.style.colorScheme = 'dark';
    })()`);
    await sleep(400);
    const mobileDarkCheck = await evalJs(`({ overflow: document.documentElement.scrollWidth > window.innerWidth })`);
    assertions.push({ name: "mobile-dark", ...mobileDarkCheck });
    await capture("eq_09_mobile_dark.png");

    console.log("DOM ASSERTIONS:", JSON.stringify(assertions, null, 2));
    console.log("RUNTIME ERRORS:", JSON.stringify(runtimeErrors, null, 2));

    ws.close();
  } finally {
    try {
      chromeProcess.kill("SIGTERM");
    } catch { }
    await sleep(250);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Verification failed:", err);
    process.exit(1);
  });
