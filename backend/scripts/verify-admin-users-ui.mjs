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
  console.log("=== RUNNING ADMIN USER MANAGEMENT UI VERIFICATION & SCREENSHOT CAPTURE ===");

  const outputDir = path.resolve(__dirname, "../../docs/audits/screenshots/admin-users");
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

  // 2. Launch headless Chrome with CDP
  const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const port = 9224;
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

    // Viewport setup (Desktop 1440x900)
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    });

    async function waitForTableReady(timeout = 15000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const res = await send("Runtime.evaluate", {
          expression: `Boolean(!document.querySelector('.animate-pulse') && (document.querySelectorAll('tbody tr').length > 0 || (document.querySelector('h3') && document.querySelector('h3').innerText.includes('No '))))`,
        });
        if (res.result?.value) {
          await sleep(600);
          return true;
        }
        await sleep(300);
      }
      return false;
    }

    console.log("Navigating to http://localhost:3000/admin/users...");
    await send("Page.navigate", { url: "http://localhost:3000/admin/users" });
    await waitForTableReady();

    // Enforce dark enterprise mode
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.add('dark'); localStorage.setItem('theme', 'dark');`,
    });
    await sleep(800);

    // 1. Capture Desktop Students Dark
    console.log("Capturing 01_desktop_students_dark.png...");
    const snap1 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "01_desktop_students_dark.png"), Buffer.from(snap1.data, "base64"));

    // 2. Click Aspirants tab
    console.log("Switching to Aspirants tab...");
    await send("Runtime.evaluate", {
      expression: `
        const btns = Array.from(document.querySelectorAll('button'));
        const tab = btns.find(b => b.innerText && b.innerText.includes('Aspirants'));
        if (tab) tab.click();
      `,
    });
    await waitForTableReady();
    await sleep(600);

    console.log("Capturing 02_desktop_aspirants_dark.png...");
    const snap2 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "02_desktop_aspirants_dark.png"), Buffer.from(snap2.data, "base64"));

    // 3. Click Experts tab
    console.log("Switching to Experts tab...");
    await send("Runtime.evaluate", {
      expression: `
        const btns = Array.from(document.querySelectorAll('button'));
        const tab = btns.find(b => b.innerText && b.innerText.includes('Experts'));
        if (tab) tab.click();
      `,
    });
    await waitForTableReady();
    await sleep(600);

    console.log("Capturing 03_desktop_experts_dark.png...");
    const snap3 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "03_desktop_experts_dark.png"), Buffer.from(snap3.data, "base64"));

    // 4. Switch back to Students and open Filters
    console.log("Switching back to Students and expanding filters...");
    await send("Runtime.evaluate", {
      expression: `
        const btns = Array.from(document.querySelectorAll('button'));
        const tab = btns.find(b => b.innerText && b.innerText.includes('Students'));
        if (tab) tab.click();
      `,
    });
    await waitForTableReady();
    await sleep(600);

    await send("Runtime.evaluate", {
      expression: `
        const btns = Array.from(document.querySelectorAll('button'));
        const filterBtn = btns.find(b => b.innerText && b.innerText.includes('Filters'));
        if (filterBtn) filterBtn.click();
      `,
    });
    await sleep(600);

    console.log("Capturing 04_desktop_filters_expanded.png...");
    const snap4 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "04_desktop_filters_expanded.png"), Buffer.from(snap4.data, "base64"));

    // 5. Open View Details Modal
    console.log("Testing View Details modal...");
    await send("Runtime.evaluate", {
      expression: `
        const viewBtn = document.querySelector('button[title=\"View Full Profile Details\"]');
        if (viewBtn) viewBtn.click();
      `,
    });
    await sleep(1000);

    console.log("Capturing 05_desktop_view_details_modal.png...");
    const snap5 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "05_desktop_view_details_modal.png"), Buffer.from(snap5.data, "base64"));

    // Close modal
    await send("Runtime.evaluate", {
      expression: `
        const closeBtn = document.querySelector('button[aria-label=\"Close modal\"]');
        if (closeBtn) closeBtn.click();
      `,
    });
    await sleep(600);

    // 6. Mobile Viewport (390x844 - iPhone 14 standard)
    console.log("Emulating Mobile Viewport (390x844)...");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 3,
      mobile: true,
    });
    await sleep(800);

    console.log("Capturing 06_mobile_students_dark.png...");
    const snap6 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "06_mobile_students_dark.png"), Buffer.from(snap6.data, "base64"));

    // 7. Check horizontal overflow on mobile
    const overflowEvaluation = await send("Runtime.evaluate", {
      expression: `
        ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
        })
      `,
      returnByValue: true,
    });
    console.log("Mobile overflow evaluation:", overflowEvaluation.result?.value);

    // 8. Open Mobile Filter Bottom Sheet
    console.log("Opening mobile filter bottom sheet...");
    await send("Runtime.evaluate", {
      expression: `
        const btns = Array.from(document.querySelectorAll('button'));
        const filterBtn = btns.find(b => b.innerText && b.innerText.includes('Filters'));
        if (filterBtn) filterBtn.click();
      `,
    });
    await sleep(800);

    console.log("Capturing 07_mobile_filter_bottom_sheet.png...");
    const snap7 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "07_mobile_filter_bottom_sheet.png"), Buffer.from(snap7.data, "base64"));

    // 9. Tablet Viewport (768x1024 - iPad)
    console.log("Emulating Tablet Viewport (768x1024)...");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 768,
      height: 1024,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await sleep(800);

    console.log("Capturing 08_tablet_students_dark.png...");
    const snap8 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "08_tablet_students_dark.png"), Buffer.from(snap8.data, "base64"));

    ws.close();
    console.log("=== UI VERIFICATION COMPLETED SUCCESSFULLY ===");
  } finally {
    chromeProcess.kill();
  }
}

main().catch((err) => {
  console.error("UI Verification error:", err);
  process.exit(1);
});
