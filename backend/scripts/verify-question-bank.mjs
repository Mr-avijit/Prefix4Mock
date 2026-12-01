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
  console.log("=== RUNNING ADMIN QUESTION BANK MULTI-THEME & VIEWPORT VERIFICATION ===");

  const outputDir = "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/screenshots";
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 1. Resolve Admin User
  const adminRes = await query(
    `SELECT u.id, u.email, u.account_status, u.onboarding_completed, r.code as role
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
  const port = 9228;
  const userDataDir = `/tmp/chrome-qb-verify-${Date.now()}`;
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
    console.log("Connected to page CDP:", pageTarget.webSocketDebuggerUrl);

    const ws = new globalThis.WebSocket(pageTarget.webSocketDebuggerUrl);
    let idCounter = 1;
    const pending = new Map();

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.method === "Runtime.exceptionThrown") {
          runtimeErrors.push(
            data.params?.exceptionDetails?.text || "Runtime exception"
          );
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
            path: window.location.pathname,
            ready: Boolean(
              window.location.pathname.includes('/admin/questions') &&
              document.body.innerText.includes('Question Bank') &&
              !document.querySelector('[aria-busy="true"]') &&
              document.querySelector('button[title="View Question Details"]')
            )
          })`
        );
        if (state?.ready) {
          await sleep(600);
          return true;
        }
        await sleep(500);
      }
      const diag = await evalJs(`({
        path: window.location.pathname,
        busy: Boolean(document.querySelector('[aria-busy="true"]')),
        viewBtn: Boolean(document.querySelector('button[title="View Question Details"]')),
        textSample: document.body.innerText.slice(0, 400)
      })`);
      throw new Error(`Timed out waiting for /admin/questions: ${JSON.stringify(diag)}`);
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

    console.log("Navigating to http://localhost:3000/admin/questions...");
    await send("Page.navigate", { url: "http://localhost:3000/admin/questions" });
    try {
      await waitForQuestionBankReady(25000);
    } catch {
      console.log("Retrying navigation after transient redirect...");
      await sleep(1500);
      await send("Page.navigate", { url: "http://localhost:3000/admin/questions" });
      await waitForQuestionBankReady(45000);
    }

    await evalJs(`document.documentElement.classList.add('dark'); localStorage.setItem('theme', 'dark');`);
    await sleep(600);
    await capture("01_qb_desktop_dark.png");

    const desktopDarkCheck = await evalJs(`(() => {
      const text = document.body.innerText;
      return {
        hasTitle: text.includes('Question Bank'),
        hasNoFakePct: !text.includes('+12%') && !text.includes('+8%'),
        hasBanner: text.includes('Centralized Expert Question Review Queue'),
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      };
    })()`);
    assertions.push({ name: "desktop_dark", ...desktopDarkCheck });

    // 2. Desktop 1440x900 — Light Mode
    await evalJs(`document.documentElement.classList.remove('dark'); localStorage.setItem('theme', 'light');`);
    await sleep(600);
    await capture("02_qb_desktop_light.png");

    const desktopLightCheck = await evalJs(`(() => {
      const mainEl = document.querySelector('main') || document.body;
      const bg = getComputedStyle(document.body).backgroundColor;
      return {
        isLightHtml: !document.documentElement.classList.contains('dark'),
        bodyBg: bg,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      };
    })()`);
    assertions.push({ name: "desktop_light", ...desktopLightCheck });

    // 3. List View (Light Mode)
    await evalJs(`document.querySelector('button[title="List View"]')?.click()`);
    await sleep(500);
    await capture("03_qb_list_light.png");

    // List View (Dark Mode)
    await evalJs(`document.documentElement.classList.add('dark'); localStorage.setItem('theme', 'dark');`);
    await sleep(500);
    await capture("04_qb_list_dark.png");

    // Switch back to Grid View + Light Mode
    await evalJs(`document.documentElement.classList.remove('dark'); document.querySelector('button[title="Grid View"]')?.click();`);
    await sleep(500);

    // 4. QuestionViewModal (Light Mode)
    await evalJs(`document.querySelector('button[title="View Question Details"]')?.click()`);
    await sleep(500);
    await capture("05_qb_view_modal_light.png");
    await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));`);
    await sleep(300);

    // 5. New Question Modal (Light & Dark Mode)
    await evalJs(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('New Question'))?.click()`);
    await sleep(600);
    await capture("06_qb_create_modal_light.png");
    await evalJs(`document.documentElement.classList.add('dark');`);
    await sleep(400);
    await capture("07_qb_create_modal_dark.png");
    await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));`);
    await sleep(300);

    // 6. Bulk Upload Modal (Light Mode)
    await evalJs(`document.documentElement.classList.remove('dark'); Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Bulk Upload'))?.click()`);
    await sleep(500);
    await capture("08_qb_bulk_upload_light.png");
    await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));`);
    await sleep(300);

    // 7. Taxonomy Modal (Light Mode)
    await evalJs(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Add Subject & Category'))?.click()`);
    await sleep(600);
    await capture("09_qb_taxonomy_light.png");
    await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));`);
    await sleep(300);

    // 8. Expert Review Queue Modal (Light Mode)
    await evalJs(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Open Review Queue'))?.click()`);
    await sleep(800);
    await capture("10_qb_expert_queue_light.png");
    await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));`);
    await sleep(300);

    // 9. Tablet 768x1024 (Dark & Light)
    await send("Emulation.setDeviceMetricsOverride", {
      width: 768,
      height: 1024,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await evalJs(`document.documentElement.classList.add('dark');`);
    await sleep(500);
    await capture("11_qb_tablet_dark.png");
    const tabletOverflow = await evalJs(`document.documentElement.scrollWidth - window.innerWidth`);
    assertions.push({ name: "tablet_overflow", overflowX: tabletOverflow });

    // 10. Mobile 390x844 (Light & Dark + Single Studio Modal)
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await evalJs(`document.documentElement.classList.remove('dark');`);
    await sleep(500);
    await capture("12_qb_mobile_light.png");

    await evalJs(`document.documentElement.classList.add('dark');`);
    await sleep(500);
    await capture("13_qb_mobile_dark.png");

    const mobileOverflow = await evalJs(`document.documentElement.scrollWidth - window.innerWidth`);
    assertions.push({ name: "mobile_overflow", overflowX: mobileOverflow });

    // Open New Question Studio on Mobile to confirm mobile parity
    await evalJs(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('New Question'))?.click()`);
    await sleep(600);
    await capture("14_qb_mobile_studio_dark.png");

    console.log("\n=== ASSERTIONS SUMMARY ===");
    console.log(JSON.stringify(assertions, null, 2));
    console.log("Runtime exceptions:", runtimeErrors.length);
    if (runtimeErrors.length > 0) {
      console.error(runtimeErrors);
    }

    ws.close();
  } finally {
    chromeProcess.kill("SIGKILL");
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
