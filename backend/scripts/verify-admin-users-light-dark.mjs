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
  console.log("=== RUNNING ADMIN USER MANAGEMENT MULTI-THEME VERIFICATION & SCREENSHOT CAPTURE ===");

  const outputDir = path.resolve(__dirname, "../../docs/audits/screenshots/user-management");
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

  // Generate Admin Session tokens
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
  const port = 9227;
  const userDataDir = `/tmp/chrome-admin-users-verify-${Date.now()}`;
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

    await send("Page.enable");
    await send("DOM.enable");
    await send("Network.enable");

    // Set auth cookies for localhost:3000
    await send("Network.setCookie", {
      name: "app_access_token",
      value: accessToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      secure: false,
    });
    await send("Network.setCookie", {
      name: "app_session",
      value: accessToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      secure: false,
    });
    await send("Network.setCookie", {
      name: "app_refresh_token",
      value: refreshToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      secure: false,
    });

    async function waitForUsersReady(timeout = 15000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const res = await send("Runtime.evaluate", {
          expression: `Boolean(!document.querySelector('.animate-pulse') && (document.querySelectorAll('table tbody tr').length > 0 || document.body.innerText.includes('User Management')))`,
        });
        if (res.result?.value) {
          await sleep(600);
          return true;
        }
        await sleep(300);
      }
      return false;
    }

    // 1. Desktop 1440x900 - Light Mode
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    });

    console.log("Navigating to http://localhost:3000/admin/users in Light Mode...");
    await send("Page.navigate", { url: "http://localhost:3000/admin/users" });
    await waitForUsersReady();

    // Enforce Light Mode
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.remove('dark'); localStorage.setItem('theme', 'light');`,
    });
    await sleep(800);

    console.log("Capturing 01_users_desktop_light.png...");
    const snap1 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "01_users_desktop_light.png"), Buffer.from(snap1.data, "base64"));

    // 2. Desktop 1440x900 - Dark Mode
    console.log("Switching to Dark Mode...");
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.add('dark'); localStorage.setItem('theme', 'dark');`,
    });
    await sleep(800);

    console.log("Capturing 02_users_desktop_dark.png...");
    const snap2 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "02_users_desktop_dark.png"), Buffer.from(snap2.data, "base64"));

    // 3. Switch back to Light Mode & Expand Filters Panel
    console.log("Switching to Light Mode and expanding filter panel...");
    await send("Runtime.evaluate", {
      expression: `
        document.documentElement.classList.remove('dark');
        localStorage.setItem('theme', 'light');
        const filterBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText && b.innerText.includes('Filters'));
        if (filterBtn) filterBtn.click();
      `,
    });
    await sleep(800);

    console.log("Capturing 03_users_filters_expanded_light.png...");
    const snap3 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "03_users_filters_expanded_light.png"), Buffer.from(snap3.data, "base64"));

    // 4. Switch Tab to Aspirants in Light Mode
    console.log("Switching to Aspirants tab in Light Mode...");
    await send("Runtime.evaluate", {
      expression: `
        const aspBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText && b.innerText.includes('Aspirants'));
        if (aspBtn) aspBtn.click();
      `,
    });
    await sleep(800);

    console.log("Capturing 04_users_tab_aspirants_light.png...");
    const snap4 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "04_users_tab_aspirants_light.png"), Buffer.from(snap4.data, "base64"));

    // 5. Tablet Viewport 768x1024 - Light Mode
    console.log("Overriding viewport to Tablet 768x1024 (Light Mode)...");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 768,
      height: 1024,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await sleep(600);

    console.log("Capturing 05_users_tablet_light.png...");
    const snap5 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "05_users_tablet_light.png"), Buffer.from(snap5.data, "base64"));

    // 6. Mobile Viewport 390x844 (iPhone 14) - Light Mode
    console.log("Overriding viewport to Mobile 390x844 (Light Mode)...");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 3,
      mobile: true,
    });
    await sleep(600);

    // Evaluate Mobile Horizontal Overflow
    const overflowEvaluation = await send("Runtime.evaluate", {
      expression: `JSON.stringify({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        bodyScrollWidth: document.body.scrollWidth,
        hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
      })`,
    });
    console.log("Mobile Overflow Evaluation (Light):", overflowEvaluation.result?.value);

    console.log("Capturing 06_users_mobile_light.png...");
    const snap6 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "06_users_mobile_light.png"), Buffer.from(snap6.data, "base64"));

    // 7. Mobile Viewport 390x844 - Dark Mode
    console.log("Switching Mobile to Dark Mode...");
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.add('dark'); localStorage.setItem('theme', 'dark');`,
    });
    await sleep(600);

    console.log("Capturing 07_users_mobile_dark.png...");
    const snap7 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "07_users_mobile_dark.png"), Buffer.from(snap7.data, "base64"));

    // 8. Capture Admin Dashboard Overview Light Mode as well (to show AdminUserDistribution in Light Mode)
    console.log("Navigating to http://localhost:3000/admin/dashboard in Light Mode...");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.remove('dark'); localStorage.setItem('theme', 'light');`,
    });
    await send("Page.navigate", { url: "http://localhost:3000/admin/dashboard" });
    await sleep(2000);
    console.log("Capturing 08_admin_overview_light_user_distribution.png...");
    const snap8 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "08_admin_overview_light_user_distribution.png"), Buffer.from(snap8.data, "base64"));

    console.log("=== ALL SCREENSHOTS SUCCESSFULLY CAPTURED IN docs/audits/screenshots/user-management/ ===");
  } catch (err) {
    console.error("Verification script failed:", err);
    throw err;
  } finally {
    try {
      chromeProcess.kill("SIGTERM");
    } catch {}
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
