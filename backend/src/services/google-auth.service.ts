import { OAuth2Client, CodeChallengeMethod } from "google-auth-library";
import crypto from "crypto";
import { config } from "../config/env";
import { logger } from "../utils/logger";

export interface GoogleUserProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  givenName: string;
  familyName: string;
  picture: string | null;
}

export interface OAuthStatePayload {
  nonce: string;
  timestamp: number;
  next?: string;
}

export class GoogleAuthService {
  private static getClient(): OAuth2Client {
    return new OAuth2Client(
      config.GOOGLE_CLIENT_ID,
      config.GOOGLE_CLIENT_SECRET,
      config.GOOGLE_CALLBACK_URL
    );
  }

  /**
   * Generates a cryptographically signed HMAC state parameter.
   */
  static generateState(nextPath?: string): string {
    const payload: OAuthStatePayload = {
      nonce: crypto.randomBytes(16).toString("hex"),
      timestamp: Date.now(),
      next: nextPath && this.isSafeRedirect(nextPath) ? nextPath : "/",
    };

    const payloadJson = JSON.stringify(payload);
    const payloadB64 = Buffer.from(payloadJson).toString("base64url");
    const hmac = crypto
      .createHmac("sha256", config.APP_SESSION_SECRET)
      .update(payloadB64)
      .digest("base64url");

    return `${payloadB64}.${hmac}`;
  }

  /**
   * Validates state signature, expiration (10m), and decodes payload.
   */
  static verifyState(state: string): OAuthStatePayload | null {
    try {
      if (!state || typeof state !== "string" || !state.includes(".")) {
        return null;
      }

      const [payloadB64, providedHmac] = state.split(".");
      if (!payloadB64 || !providedHmac) {
        return null;
      }

      const expectedHmac = crypto
        .createHmac("sha256", config.APP_SESSION_SECRET)
        .update(payloadB64)
        .digest("base64url");

      // Timing-safe HMAC equality check to prevent timing attacks
      if (!crypto.timingSafeEqual(Buffer.from(providedHmac), Buffer.from(expectedHmac))) {
        logger.warn("[GoogleAuthService] State HMAC signature mismatch.");
        return null;
      }

      const payloadJson = Buffer.from(payloadB64, "base64url").toString("utf-8");
      const payload: OAuthStatePayload = JSON.parse(payloadJson);

      // Verify expiration (max 10 minutes)
      const maxAgeMs = 10 * 60 * 1000;
      if (Date.now() - payload.timestamp > maxAgeMs) {
        logger.warn("[GoogleAuthService] State parameter expired.");
        return null;
      }

      return payload;
    } catch (err: any) {
      logger.error("[GoogleAuthService] verifyState error:", err.message);
      return null;
    }
  }

  /**
   * Generates PKCE code_verifier and code_challenge (S256).
   */
  static generatePKCE(): { codeVerifier: string; codeChallenge: string } {
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto
      .createHash("sha256")
      .update(codeVerifier)
      .digest("base64url");
    return { codeVerifier, codeChallenge };
  }

  /**
   * Generates the Google OAuth 2.0 authorization URL.
   */
  static getAuthorizationUrl(state: string, codeChallenge: string): string {
    const client = this.getClient();
    return client.generateAuthUrl({
      access_type: "offline",
      scope: ["openid", "email", "profile"],
      state,
      code_challenge: codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
      prompt: "select_account",
    });
  }

  /**
   * Exchanges authorization code for tokens and verifies ID token identity.
   */
  static async verifyCodeAndGetProfile(
    code: string,
    codeVerifier: string
  ): Promise<GoogleUserProfile> {
    const client = this.getClient();

    // 1. Exchange code for tokens using code_verifier
    const { tokens } = await client.getToken({
      code,
      codeVerifier,
    });

    if (!tokens.id_token) {
      throw new Error("Google OAuth token response did not include an ID token.");
    }

    // 2. Cryptographically verify the ID token using Google public keys
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: config.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload) {
      throw new Error("Unable to decode verified Google ID token payload.");
    }

    // 3. Validate issuer and audience claims
    const validIssuers = ["accounts.google.com", "https://accounts.google.com"];
    if (!validIssuers.includes(payload.iss)) {
      throw new Error(`Untrusted token issuer: ${payload.iss}`);
    }

    if (payload.aud !== config.GOOGLE_CLIENT_ID) {
      throw new Error("Google ID token audience mismatch.");
    }

    // 4. Strict email verification requirement
    if (!payload.email_verified) {
      throw new Error("Google account email is not verified by Google.");
    }

    if (!payload.sub || !payload.email) {
      throw new Error("Google ID token missing required subject or email claims.");
    }

    return {
      sub: payload.sub,
      email: payload.email.toLowerCase(),
      emailVerified: true,
      name: payload.name || payload.email.split("@")[0] || "Google User",
      givenName: payload.given_name || "",
      familyName: payload.family_name || "",
      picture: payload.picture || null,
    };
  }

  /**
   * Validates that a redirect path is internal and safe against open-redirect vulnerabilities.
   */
  static isSafeRedirect(urlPath: string): boolean {
    if (!urlPath || typeof urlPath !== "string") return false;
    // Allow relative paths starting with /
    if (urlPath.startsWith("/") && !urlPath.startsWith("//") && !urlPath.includes("\\")) {
      return true;
    }
    // Allow trusted frontend URLs
    try {
      const parsed = new URL(urlPath, config.FRONTEND_URL);
      const frontendOrigin = new URL(config.FRONTEND_URL).origin;
      return parsed.origin === frontendOrigin;
    } catch {
      return false;
    }
  }
}
