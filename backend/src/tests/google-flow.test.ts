import { createApp } from "../app";
import { config } from "../config/env";
import { GoogleAuthService } from "../services/google-auth.service";
import http from "http";
import { AddressInfo } from "net";

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  ❌ [FAIL] ${testName}`);
  }
}

async function runGoogleFlowTests() {
  console.log("\n=======================================================");
  console.log("  GOOGLE OAUTH REDIRECT URL & ENDPOINT VERIFICATION");
  console.log("=======================================================\n");

  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://localhost:${address.port}`;

  try {
    // ─────────────────────────────────────────────────────────────
    // 1. Verify URL Construction
    // ─────────────────────────────────────────────────────────────
    console.log("🔹 Step 1: URL Convention & Normalization Verification");
    const rawBackendUrl = config.BACKEND_URL;
    assert(!rawBackendUrl.endsWith("/api"), "config.BACKEND_URL does not end with /api");
    assert(!rawBackendUrl.endsWith("/"), "config.BACKEND_URL does not end with trailing slash");
    assert(rawBackendUrl === "http://localhost:4000", "config.BACKEND_URL is exactly http://localhost:4000");

    const expectedGoogleInitUrl = `${rawBackendUrl}/api/auth/google`;
    assert(
      expectedGoogleInitUrl === "http://localhost:4000/api/auth/google",
      "Google initiation URL is exactly http://localhost:4000/api/auth/google (NO double /api)"
    );

    const expectedCallbackUrl = config.GOOGLE_CALLBACK_URL;
    assert(
      expectedCallbackUrl === "http://localhost:4000/api/auth/google/callback",
      "Google callback URL is exactly http://localhost:4000/api/auth/google/callback (NO double /api)"
    );

    // ─────────────────────────────────────────────────────────────
    // 2. Direct Backend HTTP Request to GET /api/auth/google
    // ─────────────────────────────────────────────────────────────
    console.log("\n🔹 Step 2: Testing Backend GET /api/auth/google?next=%2F%3Fauth%3Dsignin");
    const res = await fetch(`${baseUrl}/api/auth/google?next=%2F%3Fauth%3Dsignin`, {
      method: "GET",
      redirect: "manual", // Do not follow redirect so we inspect headers
    });

    assert(res.status === 302, `Backend responds with HTTP 302 redirect (got ${res.status})`);

    const location = res.headers.get("location");
    assert(!!location, "Location header is present on redirect");

    if (location) {
      console.log(`  ℹ️ Redirect Location: ${location.substring(0, 80)}...`);
      const googleUrl = new URL(location);
      assert(googleUrl.origin === "https://accounts.google.com", "Redirects to accounts.google.com");
      assert(googleUrl.pathname === "/o/oauth2/v2/auth", "Redirect path is /o/oauth2/v2/auth");
      assert(
        googleUrl.searchParams.get("client_id") === config.GOOGLE_CLIENT_ID,
        "Google client_id matches configured client ID"
      );
      assert(
        googleUrl.searchParams.get("redirect_uri") === "http://localhost:4000/api/auth/google/callback",
        "redirect_uri passed to Google is exactly http://localhost:4000/api/auth/google/callback"
      );
      assert(
        googleUrl.searchParams.get("response_type") === "code",
        "response_type is 'code' (Authorization Code Flow)"
      );
      assert(
        googleUrl.searchParams.get("scope") === "openid email profile",
        "Requested scopes are openid, email, and profile"
      );
      assert(
        googleUrl.searchParams.get("code_challenge_method") === "S256",
        "PKCE code_challenge_method is S256"
      );
      assert(
        !!googleUrl.searchParams.get("code_challenge"),
        "PKCE code_challenge is present and non-empty"
      );

      const returnedState = googleUrl.searchParams.get("state");
      assert(!!returnedState, "Signed state parameter is passed to Google");

      if (returnedState) {
        const decodedState = GoogleAuthService.verifyState(returnedState);
        assert(decodedState !== null, "State HMAC-SHA256 signature is valid");
        assert(
          decodedState?.next === "/?auth=signin",
          "Preserved target 'next' parameter (/?auth=signin) inside signed state"
        );
      }
    }

    // ─────────────────────────────────────────────────────────────
    // 3. Verify oauth_state HttpOnly Cookie Generation
    // ─────────────────────────────────────────────────────────────
    console.log("\n🔹 Step 3: Verifying oauth_state HttpOnly Cookie");
    const setCookie = res.headers.get("set-cookie");
    assert(!!setCookie && setCookie.includes("oauth_state="), "Set-Cookie header includes oauth_state cookie");
    assert(!!setCookie && setCookie.toLowerCase().includes("httponly"), "oauth_state cookie is HttpOnly");
    assert(!!setCookie && setCookie.toLowerCase().includes("samesite=lax"), "oauth_state cookie has SameSite=Lax");

    // ─────────────────────────────────────────────────────────────
    // 4. Verify Error Handling on Callback (/api/auth/google/callback)
    // ─────────────────────────────────────────────────────────────
    console.log("\n🔹 Step 4: Testing Callback Error Handling");
    
    // A. User cancels on Google consent page
    const cancelRes = await fetch(`${baseUrl}/api/auth/google/callback?error=access_denied`, {
      method: "GET",
      redirect: "manual",
    });
    assert(cancelRes.status === 302, "User denial handled with 302 redirect back to frontend");
    const cancelLocation = cancelRes.headers.get("location");
    assert(
      !!cancelLocation && cancelLocation.includes("/?auth=error&message=access_denied"),
      "Denial redirects to frontend /?auth=error with access_denied message"
    );

    // B. Missing code or state
    const missingRes = await fetch(`${baseUrl}/api/auth/google/callback`, {
      method: "GET",
      redirect: "manual",
    });
    assert(missingRes.status === 302, "Missing code/state returns 302 redirect");
    const missingLocation = missingRes.headers.get("location");
    assert(
      !!missingLocation && missingLocation.includes("Missing+OAuth+code+or+state"),
      "Missing code/state redirects with safe error message"
    );

    // C. Missing oauth_state cookie (CSRF attack or session expired)
    const csrfRes = await fetch(`${baseUrl}/api/auth/google/callback?code=fake_code&state=fake_state`, {
      method: "GET",
      redirect: "manual",
    });
    assert(csrfRes.status === 302, "Missing oauth_state cookie rejected with 302 redirect");
    const csrfLocation = csrfRes.headers.get("location");
    assert(
      !!csrfLocation && csrfLocation.includes("OAuth+session+expired+or+invalid"),
      "CSRF attempt without cookie redirected to frontend error page"
    );

    console.log("\n=======================================================");
    console.log(`  VERIFICATION RESULTS: ${passedTests} PASSED, ${failedTests} FAILED (TOTAL: ${totalTests})`);
    console.log("=======================================================\n");

    if (failedTests > 0) {
      process.exit(1);
    }
    process.exit(0);
  } finally {
    server.close();
  }
}

runGoogleFlowTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});

